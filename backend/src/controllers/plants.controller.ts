import { Request, Response } from 'express';
import { isValidIsoDate } from '../domain/monitoring';
import { findClientById } from '../infra/repositories/clients.repository';
import {
  activatePlant as activatePlantRecord,
  findAllPlants,
  findPlantById,
  insertPlant
} from '../infra/repositories/plants.repository';

export function listPlants(_req: Request, res: Response) {
  try {
    return res.json(findAllPlants());
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao buscar plantas.' });
  }
}

export function createPlant(req: Request, res: Response) {
  try {
    const clientId = Number(req.body.client_id);
    const { name, sale_date } = req.body;
    if (!Number.isSafeInteger(clientId) || clientId <= 0) {
      return res.status(400).json({ error: 'Selecione um cliente válido.' });
    }
    if (!findClientById(clientId)) return res.status(404).json({ error: 'Cliente não encontrado.' });
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome da planta/projeto é obrigatório.' });
    }
    if (!isValidIsoDate(sale_date)) {
      return res.status(400).json({ error: 'Data da venda inválida (use YYYY-MM-DD).' });
    }

    return res.status(201).json(
      insertPlant({ client_id: clientId, name: name.trim(), sale_date })
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar planta.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Esse cliente já possui uma planta com esse nome.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao criar planta.' });
  }
}

export function activatePlant(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const { activation_date } = req.body;
    if (!isValidIsoDate(activation_date)) {
      return res.status(400).json({ error: 'Data de ativação inválida (use YYYY-MM-DD).' });
    }
    const plant = findPlantById(id);
    if (!plant) return res.status(404).json({ error: 'Planta não encontrada.' });
    if (plant.activation_date) {
      return res.status(409).json({ error: 'A planta já foi ativada.' });
    }
    if (activation_date < plant.sale_date) {
      return res.status(400).json({ error: 'A ativação não pode ser anterior à data da venda.' });
    }
    const activated = activatePlantRecord(id, activation_date);
    return res.json(activated);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao ativar planta.' });
  }
}
