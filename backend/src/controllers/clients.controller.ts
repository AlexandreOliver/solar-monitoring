import { Request, Response } from 'express';
import {
  ClientRecord,
  OverallStatus,
  isValidDocument,
  normalizeDocument,
  summarizeInverter,
  summarizeStatuses
} from '../domain/monitoring';
import {
  deleteClientById,
  findAllClients,
  findClientById,
  insertClient,
  updateClient as updateClientRecord
} from '../infra/repositories/clients.repository';
import { findAllPlants } from '../infra/repositories/plants.repository';
import { findAllInverters } from '../infra/repositories/inverters.repository';
import { findReadingsForInverterSummaries } from '../infra/repositories/readings.repository';

function maskDocument(document: string): string {
  return `${'•'.repeat(Math.max(0, document.length - 2))}${document.slice(-2)}`;
}

function publicClient(client: ClientRecord) {
  const { document_number, ...fields } = client;
  return { ...fields, document_masked: maskDocument(document_number) };
}

export function listClients(req: Request, res: Response) {
  try {
    const query = typeof req.query.q === 'string' ? req.query.q : undefined;
    const clients = findAllClients(query);
    const plants = findAllPlants();
    const inverters = findAllInverters();
    const readings = findReadingsForInverterSummaries();
    const today = new Date().toISOString().slice(0, 10);

    return res.json(
      clients.map((client) => {
        const clientPlants = plants
          .filter((plant) => plant.client_id === client.id)
          .map((plant) => {
            const plantInverters = inverters
              .filter((inverter) => inverter.plant_id === plant.id)
              .map((inverter) =>
                summarizeInverter(
                  inverter,
                  plant.activation_date,
                  readings.filter((reading) => reading.inverter_id === inverter.id),
                  today
                )
              );
            const capacity = plantInverters.reduce((total, inverter) => total + inverter.dc_capacity_kwp, 0);
            return {
              ...plant,
              total_capacity_kwp: Number(capacity.toFixed(2)),
              overall_status: summarizeStatuses(
                plantInverters.map((inverter) => inverter.overall_status)
              ),
              inverters: plantInverters
            };
          });
        const inverterStatuses: OverallStatus[] = clientPlants.flatMap((plant) =>
          plant.inverters.map((inverter) => inverter.overall_status)
        );
        const totalCapacity = clientPlants.reduce(
          (total, plant) => total + plant.total_capacity_kwp,
          0
        );
        return {
          ...publicClient(client),
          total_capacity_kwp: Number(totalCapacity.toFixed(2)),
          overall_status: summarizeStatuses(inverterStatuses),
          plants: clientPlants
        };
      })
    );
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao buscar clientes.' });
  }
}

export function createClient(req: Request, res: Response) {
  try {
    const { name, document_type, document_number } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    }
    if (document_type !== 'CPF' && document_type !== 'CNPJ') {
      return res.status(400).json({ error: 'Tipo de documento deve ser CPF ou CNPJ.' });
    }
    if (typeof document_number !== 'string') {
      return res.status(400).json({ error: 'CPF/CNPJ é obrigatório.' });
    }
    const normalizedDocument = normalizeDocument(document_type, document_number);
    if (!isValidDocument(document_type, normalizedDocument)) {
      return res.status(400).json({ error: `${document_type} inválido.` });
    }

    const created = insertClient({
      name: name.trim(),
      document_type,
      document_number: normalizedDocument
    });
    return res.status(201).json(publicClient(created));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar cliente.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um cliente com esse CPF/CNPJ.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao criar cliente.' });
  }
}

export function updateClient(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const existing = findClientById(id);
    if (!existing) return res.status(404).json({ error: 'Cliente não encontrado.' });

    const { name } = req.body;
    if (typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    }

    const hasDocument = typeof req.body.document_number === 'string' && req.body.document_number.trim();
    const documentType = hasDocument ? req.body.document_type : existing.document_type;
    const normalizedDocument = hasDocument
      ? normalizeDocument(documentType, req.body.document_number)
      : existing.document_number;
    if (documentType !== 'CPF' && documentType !== 'CNPJ') {
      return res.status(400).json({ error: 'Tipo de documento deve ser CPF ou CNPJ.' });
    }
    if (!isValidDocument(documentType, normalizedDocument)) {
      return res.status(400).json({ error: `${documentType} inválido.` });
    }

    const updated = updateClientRecord({
      id,
      name: name.trim(),
      document_type: documentType,
      document_number: normalizedDocument
    });
    if (!updated) return res.status(404).json({ error: 'Cliente não encontrado.' });
    return res.json(publicClient(updated));
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar cliente.';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um cliente com esse CPF/CNPJ.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao atualizar cliente.' });
  }
}

export function deleteClient(req: Request, res: Response) {
  const id = Number(req.params.id);
  if (!Number.isSafeInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'ID inválido.' });
  }

  const changes = deleteClientById(id);
  if (changes === 0) return res.status(404).json({ error: 'Cliente não encontrado.' });
  return res.json({ deleted: true });
}
