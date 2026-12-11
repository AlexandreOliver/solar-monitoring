import { Request, Response } from 'express';
import { isValidIsoDate } from '../domain/monitoring';
import {
  addFollowupAction,
  findFollowupById,
  findFollowups,
  FollowupActionType,
  FollowupActionResult,
  FollowupStatus,
  updateFollowupStatus
} from '../infra/repositories/followups.repository';

const actionTypes: FollowupActionType[] = ['cleaning', 'inspection', 'diagnosis', 'customer_contact', 'configuration', 'repair', 'other'];
const actionResults: FollowupActionResult[] = ['resolved', 'monitoring', 'not_resolved'];
const followupStatuses: FollowupStatus[] = ['open', 'monitoring', 'resolved'];

export function listFollowups(req: Request, res: Response) {
  try {
    const status = typeof req.query.status === 'string' ? req.query.status : undefined;
    const situation = typeof req.query.situation === 'string' ? req.query.situation : undefined;
    const query = typeof req.query.q === 'string' ? req.query.q.trim() : undefined;
    return res.json(findFollowups({ status, situation, query }));
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: 'Erro ao buscar acompanhamentos.' });
  }
}

export function getFollowup(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'ID inválido.' });
  const followup = findFollowupById(id);
  if (!followup) return res.status(404).json({ error: 'Acompanhamento não encontrado.' });
  return res.json(followup);
}

export function createFollowupAction(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'ID inválido.' });
  if (!findFollowupById(id)) return res.status(404).json({ error: 'Acompanhamento não encontrado.' });

  const { action_date, action_type, description, result } = req.body;
  if (!isValidIsoDate(action_date)) return res.status(400).json({ error: 'Data da ação inválida (use YYYY-MM-DD).' });
  if (!actionTypes.includes(action_type)) return res.status(400).json({ error: 'Tipo de ação inválido.' });
  if (typeof description !== 'string' || !description.trim()) return res.status(400).json({ error: 'Descrição da ação é obrigatória.' });
  if (!actionResults.includes(result)) return res.status(400).json({ error: 'Resultado da ação inválido.' });

  const action = addFollowupAction({
    followupId: id,
    actionDate: action_date,
    actionType: action_type,
    description: description.trim(),
    result
  });
  return res.status(201).json(action);
}

export function changeFollowupStatus(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) return res.status(400).json({ error: 'ID inválido.' });
  if (!findFollowupById(id)) return res.status(404).json({ error: 'Acompanhamento não encontrado.' });

  const { status, final_observation } = req.body;
  if (!followupStatuses.includes(status)) return res.status(400).json({ error: 'Status de acompanhamento inválido.' });
  if (final_observation !== undefined && typeof final_observation !== 'string') {
    return res.status(400).json({ error: 'Observação final deve ser texto.' });
  }

  return res.json(updateFollowupStatus({
    followupId: id,
    status,
    finalObservation: final_observation
  }));
}
