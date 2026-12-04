import { Request, Response } from 'express';
import { computeStatus, VALID_STAGES } from '../domain/monitoring';
import {
  deleteReadingById,
  findClientId,
  findReadings,
  insertReading
} from '../infra/repositories/readings.repository';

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

export function createReading(req: Request, res: Response) {
  try {
    const {
      client_id,
      reading_date,
      stage,
      expected_kwh,
      actual_kwh,
      observations = ''
    } = req.body;

    const clientId = Number(client_id);
    if (!clientId) return res.status(400).json({ error: 'Selecione um cliente válido.' });
    if (!findClientId(clientId)) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }
    if (!reading_date || !/^\d{4}-\d{2}-\d{2}$/.test(reading_date)) {
      return res.status(400).json({ error: 'Data de leitura inválida.' });
    }
    if (!VALID_STAGES.includes(stage)) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }

    const expectedKwh = Number(expected_kwh);
    const actualKwh = Number(actual_kwh);
    if (!expectedKwh || expectedKwh <= 0) {
      return res.status(400).json({ error: 'Geração esperada (kWh) deve ser maior que zero.' });
    }
    if (Number.isNaN(actualKwh) || actualKwh < 0) {
      return res.status(400).json({ error: 'Geração real (kWh) deve ser zero ou maior.' });
    }

    const normalizedObservations = String(observations).trim();
    const id = insertReading({
      client_id: clientId,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      observations: normalizedObservations
    });
    const efficiency = actualKwh / expectedKwh;

    return res.status(201).json({
      id,
      client_id: clientId,
      reading_date,
      stage,
      expected_kwh: expectedKwh,
      actual_kwh: actualKwh,
      efficiency,
      status: computeStatus(efficiency),
      observations: normalizedObservations
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao salvar leitura.' });
  }
}

export function deleteReading(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID inválido.' });

  const changes = deleteReadingById(id);
  if (changes === 0) return res.status(404).json({ error: 'Leitura não encontrada.' });
  return res.json({ deleted: true });
}
