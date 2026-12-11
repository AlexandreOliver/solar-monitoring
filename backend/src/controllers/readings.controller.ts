import { Request, Response } from 'express';
import {
  computeStatus,
  daysForStage,
  estimateExpectedKwh,
  buildReadingSchedule,
  getReadingDateIssue,
  isValidIsoDate,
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
  findReadingCycleById
} from '../infra/repositories/reading-cycles.repository';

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
    const { reading_date, stage, observations = '' } = req.body;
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
    if (typeof stage !== 'string' || !VALID_STAGES.includes(stage)) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }

    let cycleId: number | undefined;
    let cycleDay: number | undefined;
    if (VALID_STAGES.slice(0, 7).includes(stage)) {
      cycleId = req.body.cycle_id === undefined
        ? findOpenReadingCycle(inverterId)?.id
        : Number(req.body.cycle_id);
      cycleDay = req.body.cycle_day === undefined
        ? Number(stage.replace('Dia ', ''))
        : Number(req.body.cycle_day);

      if (cycleId === undefined || !Number.isSafeInteger(cycleId) || cycleId <= 0) {
        return res.status(409).json({ error: 'Inicie ou selecione um ciclo de leitura para este inversor.' });
      }
      if (!Number.isSafeInteger(cycleDay) || cycleDay < 1 || cycleDay > 7) {
        return res.status(400).json({ error: 'Dia do ciclo inválido; use um dia de 1 a 7.' });
      }
      const selectedCycleId: number = cycleId;
      const cycle = findReadingCycleById(selectedCycleId);
      if (!cycle || cycle.inverter_id !== inverterId) {
        return res.status(409).json({ error: 'O ciclo selecionado não pertence a este inversor.' });
      }
      if (cycle.status !== 'open') {
        return res.status(409).json({ error: 'Não é possível registrar leitura em um ciclo concluído.' });
      }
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

    const expectedKwh = estimateExpectedKwh(inverter.dc_capacity_kwp, daysForStage(stage));
    const normalizedObservations =
      typeof observations === 'string' ? observations.trim() : '';
    const id = insertReading({
      inverter_id: inverterId,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      observations: normalizedObservations,
      cycle_id: cycleId,
      cycle_day: cycleDay
    });
    const efficiency = actualKwh / expectedKwh;
    if (cycleId) completeReadingCycle(cycleId);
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
      observations: normalizedObservations
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao salvar leitura.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma leitura para esse inversor e etapa.' });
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

    const expectedKwh =
      stage === existing.stage
        ? existing.expected_kwh
        : estimateExpectedKwh(existing.dc_capacity_kwp, daysForStage(stage));

    let editCycleId: number | null = null;
    let editCycleDay: number | null = null;
    if (VALID_STAGES.slice(0, 7).includes(stage)) {
      editCycleId = existing.cycle_id ?? findOpenReadingCycle(existing.inverter_id)?.id ?? null;
      editCycleDay = Number(stage.replace('Dia ', ''));
      if (!editCycleId) {
        return res.status(409).json({ error: 'Inicie ou selecione um ciclo de leitura para este inversor.' });
      }
      const selectedCycle = findReadingCycleById(editCycleId);
      if (!selectedCycle || selectedCycle.inverter_id !== existing.inverter_id) {
        return res.status(409).json({ error: 'O ciclo da leitura não pertence a este inversor.' });
      }
    }

    updateReadingRecord({
      id,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      observations: observations.trim(),
      cycle_id: editCycleId ?? undefined,
      cycle_day: editCycleDay ?? undefined
    });
    const efficiency = actualKwh / expectedKwh;
    syncAllInverterFollowups();
    return res.json({
      ...existing,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      efficiency,
      status: computeStatus(efficiency),
      observations: observations.trim()
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar leitura.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe uma leitura para esse inversor e etapa.' });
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
  syncAllInverterFollowups();
  return res.json({ deleted: true });
}
