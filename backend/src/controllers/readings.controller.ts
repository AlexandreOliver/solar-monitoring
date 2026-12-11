import { Request, Response } from 'express';
import {
  computeStatus,
  daysForCycleInterval,
  DAILY_STAGES,
  estimateExpectedKwh,
  buildReadingSchedule,
  cycleDateForStep,
  cycleStepForReadingDate,
  getReadingDateIssue,
  isValidIsoDate,
  readingStageForCycle,
  ReadingScheduleType,
  VALID_STAGES
} from '../domain/monitoring';
import {
  deleteReadingById,
  findReadingById,
  findReadings,
  findReadingScheduleSources,
  insertReading,
  updateReading as updateReadingRecord
} from '../infra/repositories/readings.repository';
import {
  findActiveInverterForReading,
  findInverterById
} from '../infra/repositories/inverters.repository';
import { syncAllInverterFollowups } from '../infra/repositories/followups.repository';
import {
  completeReadingCycle,
  findOpenReadingCycle,
  findReadingCycleById,
  syncReadingCycleStatus
} from '../infra/repositories/reading-cycles.repository';

function readingCycleStage(stage: string): { scheduleType: ReadingScheduleType; step: number } | null {
  const dailyStep = /^Dia ([1-7])$/.exec(stage);
  if (dailyStep) return { scheduleType: 'daily', step: Number(dailyStep[1]) };
  if (stage === '6 Meses') return { scheduleType: 'semiannual', step: 1 };
  if (stage === '1 Ano') return { scheduleType: 'semiannual', step: 2 };
  return null;
}

function readingDateError(issue: ReturnType<typeof getReadingDateIssue>): string | null {
  if (issue === 'activation_date') {
    return 'A leitura deve ser posterior à data de ativação da planta (vistoria).';
  }
  if (issue === 'daily_date_not_complete') {
    return 'Leituras diárias só podem ser registradas para um dia anterior a hoje.';
  }
  if (issue === 'edit_date_not_past') {
    return 'Leituras só podem ser editadas com uma data anterior a hoje.';
  }
  return null;
}

export function listReadings(req: Request, res: Response) {
  try {
    const { clientId, stage, status } = req.query;
    const rows = findReadings({
      clientId: clientId as string | undefined,
      stage: stage as string | undefined
    });
    const enriched = rows
      .map((row) => {
        const efficiency = row.expected_kwh > 0 ? row.actual_kwh / row.expected_kwh : 0;
        return { ...row, efficiency, status: computeStatus(efficiency) };
      })
      .filter((row) => !status || status === 'ALL' || row.status === status);
    return res.json(enriched);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao buscar leituras.' });
  }
}

export function listReadingSchedule(_req: Request, res: Response) {
  try {
    const today = new Date().toISOString().slice(0, 10);
    return res.json(buildReadingSchedule(findReadingScheduleSources(), today));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao calcular o cronograma de leituras.' });
  }
}

export function createReading(req: Request, res: Response) {
  try {
    const inverterId = Number(req.body.inverter_id);
    const { reading_date, observations = '' } = req.body;
    const requestedStage: unknown = req.body.stage;
    const rawActual = req.body.actual_kwh;
    if (!Number.isSafeInteger(inverterId) || inverterId <= 0) {
      return res.status(400).json({ error: 'Selecione um inversor válido.' });
    }
    const existingInverter = findInverterById(inverterId);
    if (!existingInverter) return res.status(404).json({ error: 'Inversor não encontrado.' });
    if (existingInverter.status !== 'active') {
      return res.status(409).json({ error: 'Leituras só podem ser registradas para inversores ativos.' });
    }
    const inverter = findActiveInverterForReading(inverterId);
    if (!inverter) {
      return res.status(409).json({ error: 'Leituras só podem ser registradas para inversores ativos.' });
    }
    if (!inverter.activation_date) {
      return res.status(409).json({ error: 'A planta do inversor ainda não foi ativada.' });
    }
    if (!isValidIsoDate(reading_date)) {
      return res.status(400).json({ error: 'Data de leitura inválida (use YYYY-MM-DD).' });
    }
    if (
      requestedStage !== undefined &&
      (typeof requestedStage !== 'string' || !VALID_STAGES.includes(requestedStage))
    ) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }

    const requestedSchedule = typeof requestedStage === 'string'
      ? readingCycleStage(requestedStage)
      : null;
    const scheduleType = requestedSchedule?.scheduleType ?? 'daily';
    const requestedCycleId = req.body.cycle_id === undefined
      ? findOpenReadingCycle(inverterId, scheduleType)?.id
      : Number(req.body.cycle_id);
    if (
      requestedCycleId === undefined ||
      !Number.isSafeInteger(requestedCycleId) ||
      requestedCycleId <= 0
    ) {
      return res.status(409).json({
        error: scheduleType === 'semiannual'
          ? 'Não há um ciclo semestral aberto para este inversor.'
          : 'Inicie ou selecione um ciclo diário para este inversor.'
      });
    }
    const cycle = findReadingCycleById(requestedCycleId);
    if (!cycle || cycle.inverter_id !== inverterId) {
      return res.status(409).json({ error: 'O ciclo selecionado não pertence a este inversor.' });
    }
    if (cycle.schedule_type !== scheduleType) {
      return res.status(400).json({ error: 'O tipo da leitura não corresponde ao ciclo selecionado.' });
    }
    if (cycle.status !== 'open') {
      return res.status(409).json({ error: 'Não é possível registrar leitura em um ciclo concluído.' });
    }

    let cycleStep: number;
    if (scheduleType === 'daily') {
      const inferredStep = cycleStepForReadingDate(
        cycle.started_at,
        reading_date,
        cycle.interval_value,
        cycle.interval_unit,
        cycle.reading_count
      );
      if (inferredStep === null) {
        const firstDate = cycleDateForStep(
          cycle.started_at,
          cycle.interval_value,
          cycle.interval_unit,
          1
        );
        const lastDate = cycleDateForStep(
          cycle.started_at,
          cycle.interval_value,
          cycle.interval_unit,
          cycle.reading_count
        );
        return res.status(400).json({
          error: `A data da geração precisa estar entre ${firstDate} e ${lastDate} para o Ciclo ${cycle.cycle_number}.`
        });
      }
      cycleStep = inferredStep;
    } else {
      if (!requestedSchedule) {
        return res.status(400).json({ error: 'Selecione a leitura semestral que deseja registrar.' });
      }
      cycleStep = requestedSchedule.step;
      if (cycleStep > cycle.reading_count) {
        return res.status(400).json({ error: 'O passo informado não existe neste ciclo.' });
      }
    }

    const stage = readingStageForCycle(
      cycle.schedule_type,
      cycle.interval_value,
      cycle.interval_unit,
      cycleStep
    );
    if (
      typeof requestedStage === 'string' &&
      DAILY_STAGES.includes(requestedStage) &&
      requestedStage !== stage
    ) {
      return res.status(400).json({
        error: `Pela data da geração, esta leitura corresponde a ${stage} do Ciclo ${cycle.cycle_number}.`
      });
    }
    const legacyCycleDay = req.body.cycle_day === undefined ? undefined : Number(req.body.cycle_day);
    const requestedCycleStep = req.body.cycle_step === undefined ? legacyCycleDay : Number(req.body.cycle_step);
    if (requestedCycleStep !== undefined && requestedCycleStep !== cycleStep) {
      return res.status(400).json({
        error: `Pela data e configuração do ciclo, esta leitura corresponde ao passo ${cycleStep}.`
      });
    }

    const dateIssue = getReadingDateIssue(
      stage,
      reading_date,
      inverter.activation_date,
      new Date().toISOString().slice(0, 10),
      'create'
    );
    const dateError = readingDateError(dateIssue);
    if (dateError) return res.status(400).json({ error: dateError });
    if (rawActual === undefined || rawActual === null || rawActual === '') {
      return res.status(400).json({ error: 'Geração real (kWh) é obrigatória.' });
    }

    const actualKwh = Number(rawActual);
    if (!Number.isFinite(actualKwh) || actualKwh < 0) {
      return res.status(400).json({ error: 'Geração real (kWh) deve ser zero ou maior.' });
    }

    const expectedKwh = estimateExpectedKwh(
      inverter.dc_capacity_kwp,
      daysForCycleInterval(cycle.interval_value, cycle.interval_unit)
    );
    const normalizedObservations =
      typeof observations === 'string' ? observations.trim() : '';
    const id = insertReading({
      inverter_id: inverterId,
      reading_date,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      observations: normalizedObservations,
      cycle_id: cycle.id,
      cycle_step: cycleStep
    });
    const efficiency = actualKwh / expectedKwh;
    completeReadingCycle(cycle.id);
    syncAllInverterFollowups();

    return res.status(201).json({
      id,
      inverter_id: inverterId,
      client_id: inverter.client_id,
      client_name: inverter.client_name,
      plant_id: inverter.plant_id,
      plant_name: inverter.plant_name,
      manufacturer: inverter.manufacturer,
      inverter_model: inverter.model,
      serial_number: inverter.serial_number,
      dc_capacity_kwp: inverter.dc_capacity_kwp,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      efficiency,
      status: computeStatus(efficiency),
      observations: normalizedObservations,
      cycle_id: cycle.id,
      cycle_day: cycle.schedule_type === 'daily' ? cycleStep : null,
      cycle_step: cycleStep,
      cycle_number: cycle.cycle_number,
      schedule_type: cycle.schedule_type
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao salvar leitura.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma leitura para esse passo do ciclo.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao salvar leitura.' });
  }
}

export function editReading(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const existing = findReadingById(id);
    if (!existing) return res.status(404).json({ error: 'Leitura não encontrada.' });

    const { reading_date, stage, observations = '' } = req.body;
    const rawActual = req.body.actual_kwh;
    if (!isValidIsoDate(reading_date)) {
      return res.status(400).json({ error: 'Data de leitura inválida (use YYYY-MM-DD).' });
    }
    if (typeof stage !== 'string' || !VALID_STAGES.includes(stage)) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }
    if (!existing.activation_date) {
      return res.status(409).json({ error: 'A planta do inversor ainda não foi ativada.' });
    }
    const dateIssue = getReadingDateIssue(
      stage,
      reading_date,
      existing.activation_date,
      new Date().toISOString().slice(0, 10),
      'edit'
    );
    const dateError = readingDateError(dateIssue);
    if (dateError) return res.status(400).json({ error: dateError });
    if (rawActual === undefined || rawActual === null || rawActual === '') {
      return res.status(400).json({ error: 'Geração real (kWh) é obrigatória.' });
    }
    const actualKwh = Number(rawActual);
    if (!Number.isFinite(actualKwh) || actualKwh < 0) {
      return res.status(400).json({ error: 'Geração real (kWh) deve ser zero ou maior.' });
    }
    if (typeof observations !== 'string') {
      return res.status(400).json({ error: 'Observações devem ser texto.' });
    }

    const target = readingCycleStage(stage);
    if (!target) return res.status(400).json({ error: 'Etapa inválida.' });
    const existingCycle = existing.cycle_id
      ? findReadingCycleById(existing.cycle_id)
      : undefined;
    const targetCycle = existingCycle?.schedule_type === target.scheduleType
      ? existingCycle
      : findOpenReadingCycle(existing.inverter_id, target.scheduleType);
    if (!targetCycle || targetCycle.inverter_id !== existing.inverter_id) {
      return res.status(409).json({
        error: target.scheduleType === 'daily'
          ? 'Inicie ou selecione um ciclo diário para este inversor.'
          : 'Não há um ciclo semestral aberto para este inversor.'
      });
    }

    let cycleStep = target.step;
    if (target.scheduleType === 'daily') {
      const stepFromDate = cycleStepForReadingDate(
        targetCycle.started_at,
        reading_date,
        targetCycle.interval_value,
        targetCycle.interval_unit,
        targetCycle.reading_count
      );
      if (stepFromDate === null) {
        return res.status(400).json({
          error: 'A data da leitura não corresponde a um dia do ciclo selecionado.'
        });
      }
      if (stepFromDate !== target.step) {
        return res.status(400).json({
          error: `Pela data da geração, esta leitura corresponde a ${readingStageForCycle(
            targetCycle.schedule_type,
            targetCycle.interval_value,
            targetCycle.interval_unit,
            stepFromDate
          )}.`
        });
      }
      cycleStep = stepFromDate;
    }

    const expectedKwh =
      existing.cycle_id === targetCycle.id && existing.cycle_step === cycleStep
        ? existing.expected_kwh
        : estimateExpectedKwh(
            existing.dc_capacity_kwp,
            daysForCycleInterval(targetCycle.interval_value, targetCycle.interval_unit)
          );
    const updated = updateReadingRecord({
      id,
      reading_date,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      observations: observations.trim(),
      cycle_id: targetCycle.id,
      cycle_step: cycleStep
    });
    if (updated === 0) return res.status(404).json({ error: 'Leitura não encontrada.' });
    if (existing.cycle_id) syncReadingCycleStatus(existing.cycle_id);
    syncReadingCycleStatus(targetCycle.id);
    const efficiency = actualKwh / expectedKwh;
    syncAllInverterFollowups();
    return res.json({
      ...existing,
      reading_date,
      stage,
      cycle_id: targetCycle.id,
      cycle_step: cycleStep,
      cycle_day: target.scheduleType === 'daily' ? cycleStep : null,
      cycle_number: targetCycle.cycle_number,
      schedule_type: target.scheduleType,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      efficiency,
      status: computeStatus(efficiency),
      observations: observations.trim()
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar leitura.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma leitura para esse passo do ciclo.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao atualizar leitura.' });
  }
}

export function deleteReading(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  const existing = findReadingById(id);
  if (!existing) return res.status(404).json({ error: 'Leitura não encontrada.' });
  const changes = deleteReadingById(id);
  if (changes === 0) return res.status(404).json({ error: 'Leitura não encontrada.' });
  if (existing.cycle_id) syncReadingCycleStatus(existing.cycle_id);
  syncAllInverterFollowups();
  return res.json({ deleted: true });
}
