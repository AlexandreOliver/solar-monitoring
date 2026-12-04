import { Request, Response } from 'express';
import { summarizeClient } from '../domain/monitoring';
import {
  deleteClientById,
  findAllClients,
  findReadingsForClientSummaries,
  insertClient
} from '../infra/repositories/clients.repository';

export function listClients(_req: Request, res: Response) {
  try {
    const clients = findAllClients();
    const readings = findReadingsForClientSummaries();
    const todayIso = new Date().toISOString().slice(0, 10);
    const enriched = clients.map((client) =>
      summarizeClient(
        client,
        readings.filter((reading) => reading.client_id === client.id),
        todayIso
      )
    );
    return res.json(enriched);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao buscar clientes.' });
  }
}

export function createClient(req: Request, res: Response) {
  try {
    const {
      name,
      sale_date,
      capacity_kwp,
      activation_date,
      inverter_model = '',
      notes = ''
    } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    }

    const capacity = Number(capacity_kwp);
    if (!capacity || capacity <= 0) {
      return res.status(400).json({ error: 'Potência (kWp) deve ser maior que zero.' });
    }
    if (!activation_date || !/^\d{4}-\d{2}-\d{2}$/.test(activation_date)) {
      return res.status(400).json({ error: 'Data de ativação inválida (use YYYY-MM-DD).' });
    }
    if (!sale_date || !/^\d{4}-\d{2}-\d{2}$/.test(sale_date)) {
      return res.status(400).json({ error: 'Data de venda inválida (use YYYY-MM-DD).' });
    }

    const created = insertClient({
      name: name.trim(),
      sale_date,
      capacity_kwp: capacity,
      activation_date,
      inverter_model: String(inverter_model).trim(),
      notes: String(notes).trim()
    });
    return res.status(201).json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar cliente';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um cliente cadastrado com esse nome.' });
    }
    return res.status(500).json({ error: message });
  }
}

export function deleteClient(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID inválido.' });

  const changes = deleteClientById(id);
  if (changes === 0) return res.status(404).json({ error: 'Cliente não encontrado.' });
  return res.json({ deleted: true });
}
