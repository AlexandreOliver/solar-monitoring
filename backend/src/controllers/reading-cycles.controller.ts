import { Request, Response } from 'express';
import { isValidIsoDate, ReadingScheduleType } from '../domain/monitoring';
import {
  completeReadingCycle,
  createReadingCycle,
  findReadingCycleById,
  findReadingCycles
} from '../infra/repositories/reading-cycles.repository';

export function listReadingCycles(req: Request, res: Response) {
  try {
    const inverterId = req.query.inverterId ? Number(req.query.inverterId) : undefined;
    if (inverterId !== undefined && (!Number.isSafeInteger(inverterId) || inverterId <= 0)) {
      return res.status(400).json({ error: 'ID de inversor inválido.' });
    }
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const scheduleType = req.query.scheduleType === undefined
      ? undefined
      : req.query.scheduleType;
    if (scheduleType !== undefined && scheduleType !== 'daily' && scheduleType !== 'semiannual') {
      return res.status(400).json({ error: 'Tipo de ciclo inválido.' });
    }
    return res.json(findReadingCycles(inverterId, status, scheduleType as ReadingScheduleType | undefined));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar ciclos de leitura.' });
  }
}

export function createReadingCycleHandler(req: Request, res: Response) {
  try {
    const inverterId = Number(req.body.inverter_id);
    if (!Number.isSafeInteger(inverterId) || inverterId <= 0) {
      return res.status(400).json({ error: 'Selecione um inversor válido.' });
    }
    if (!isValidIsoDate(req.body.started_at)) {
      return res.status(400).json({ error: 'Data inicial inválida (use YYYY-MM-DD).' });
    }

    const cycleType = req.body.cycle_type === 'followup' ? 'followup' : 'initial';
    if (req.body.cycle_type !== undefined && cycleType !== req.body.cycle_type) {
      return res.status(400).json({ error: 'Tipo de ciclo inválido.' });
    }
    const scheduleType = req.body.schedule_type === undefined ? 'daily' : req.body.schedule_type;
    if (scheduleType !== 'daily' && scheduleType !== 'semiannual') {
      return res.status(400).json({ error: 'Tipo de programação inválido.' });
    }

    const sourceFollowupId = req.body.source_followup_id === undefined
      ? undefined
      : Number(req.body.source_followup_id);
    if (sourceFollowupId !== undefined && (!Number.isSafeInteger(sourceFollowupId) || sourceFollowupId <= 0)) {
      return res.status(400).json({ error: 'Acompanhamento de origem inválido.' });
    }

    const cycle = createReadingCycle({
      inverterId,
      startedAt: req.body.started_at,
      cycleType,
      scheduleType,
      sourceFollowupId
    });
    return res.status(201).json(cycle);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Erro ao criar ciclo.';
    if (message.includes('Já existe um ciclo aberto')) return res.status(409).json({ error: message });
    if (message.includes('não encontrado') || message.includes('ativos')) {
      return res.status(409).json({ error: message });
    }
    console.error(error);
    return res.status(500).json({ error: 'Erro ao criar ciclo.' });
  }
}

export function completeReadingCycleHandler(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'ID inválido.' });
  if (!findReadingCycleById(id)) return res.status(404).json({ error: 'Ciclo não encontrado.' });
  const cycle = completeReadingCycle(id);
  if (!cycle) return res.status(409).json({ error: 'O ciclo já está concluído.' });
  return res.json(cycle);
}
