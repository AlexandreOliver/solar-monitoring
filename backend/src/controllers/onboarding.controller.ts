import { Request, Response } from 'express';
import {
  DocumentType,
  isValidDocument,
  isValidIsoDate,
  normalizeDocument
} from '../domain/monitoring';
import {
  createPlantOnboarding,
  OnboardingClientNotFoundError,
  OnboardingPlantNotFoundError,
  OnboardingInverterInput,
  PlantOnboardingInput
} from '../infra/repositories/onboarding.repository';
import { findClientById } from '../infra/repositories/clients.repository';
import { findPlantById } from '../infra/repositories/plants.repository';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isDocumentType(value: unknown): value is DocumentType {
  return value === 'CPF' || value === 'CNPJ';
}

function validateInverters(value: unknown): OnboardingInverterInput[] | null {
  if (!Array.isArray(value)) return null;

  const seenSerials = new Set<string>();
  const inverters: OnboardingInverterInput[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    const manufacturer = typeof item.manufacturer === 'string' ? item.manufacturer.trim() : '';
    const model = typeof item.model === 'string' ? item.model.trim() : '';
    if (
      item.serial_number !== undefined &&
      item.serial_number !== null &&
      typeof item.serial_number !== 'string'
    ) {
      return null;
    }
    const serialNumber =
      typeof item.serial_number === 'string' ? item.serial_number.trim() || null : null;
    const capacity = Number(item.dc_capacity_kwp);
    const status = item.status;

    if (!manufacturer || !model || !Number.isFinite(capacity) || capacity <= 0) return null;
    if (status !== 'planned' && status !== 'installed') return null;
    if (status === 'installed' && !serialNumber) return null;

    if (serialNumber) {
      const serialKey = `${manufacturer.toLowerCase()}|${serialNumber.toLowerCase()}`;
      if (seenSerials.has(serialKey)) return null;
      seenSerials.add(serialKey);
    }

    inverters.push({
      manufacturer,
      model,
      serial_number: serialNumber,
      dc_capacity_kwp: capacity,
      status
    });
  }
  return inverters;
}

function createAndRespond(input: PlantOnboardingInput, res: Response) {
  try {
    const created = createPlantOnboarding(input);
    return res.status(201).json({
      client_id: created.client.id,
      plant: created.plant,
      inverters: created.inverters
    });
  } catch (error) {
    if (error instanceof OnboardingClientNotFoundError) {
      return res.status(404).json({ error: error.message });
    }
    if (error instanceof OnboardingPlantNotFoundError) {
      return res.status(404).json({ error: error.message });
    }
    const message = error instanceof Error ? error.message : 'Erro ao salvar o cadastro.';
    if (message.includes('clients.document_type')) {
      return res.status(409).json({ error: 'Já existe um cliente com esse CPF/CNPJ.' });
    }
    if (message.includes('plants.client_id')) {
      return res.status(409).json({ error: 'Esse cliente já possui uma planta com esse nome.' });
    }
    if (
      message.includes('unique_inverter_manufacturer_serial') ||
      (message.includes('inverters.manufacturer') && message.includes('inverters.serial_number'))
    ) {
      return res.status(409).json({ error: 'Já existe um inversor com esse fabricante e SN.' });
    }
    console.error(error);
    return res.status(500).json({ error: 'Erro ao salvar o cadastro.' });
  }
}

export function createPlantOnboardingHandler(req: Request, res: Response) {
  const body: unknown = req.body;
  if (!isRecord(body)) {
    return res.status(400).json({ error: 'Informe os dados para o cadastro.' });
  }

  if (
    Array.isArray(body.inverters) &&
    body.inverters.some(
      (item) =>
        isRecord(item) &&
        item.status === 'installed' &&
        (typeof item.serial_number !== 'string' || !item.serial_number.trim())
    )
  ) {
    return res.status(400).json({ error: 'SN é obrigatório para inversor instalado.' });
  }

  const inverters = validateInverters(body.inverters ?? []);
  if (!inverters) {
    return res.status(400).json({
      error: 'Confira fabricante, modelo, potência, status e SN dos inversores.'
    });
  }

  if (body.mode === 'existing_plant') {
    const plantId = Number(body.plant_id);
    if (!Number.isSafeInteger(plantId) || plantId <= 0) {
      return res.status(400).json({ error: 'Selecione uma planta válida.' });
    }
    if (!findPlantById(plantId)) {
      return res.status(404).json({ error: 'Planta não encontrada.' });
    }
    if (!inverters.length) {
      return res.status(400).json({ error: 'Informe ao menos um inversor para adicionar à planta.' });
    }
    return createAndRespond({ mode: 'existing_plant', plant_id: plantId, inverters }, res);
  }

  if (body.mode !== 'new_plant' || !isRecord(body.client) || !isRecord(body.plant)) {
    return res.status(400).json({ error: 'Informe os dados do cliente e da planta.' });
  }

  let client: Extract<PlantOnboardingInput, { mode: 'new_plant' }>['client'];
  if (body.client.mode === 'existing') {
    const clientId = Number(body.client.client_id);
    if (!Number.isSafeInteger(clientId) || clientId <= 0) {
      return res.status(400).json({ error: 'Selecione um cliente válido.' });
    }
    if (!findClientById(clientId)) {
      return res.status(404).json({ error: 'Cliente não encontrado.' });
    }
    client = { mode: 'existing', client_id: clientId };
  } else if (body.client.mode === 'new') {
    const name = typeof body.client.name === 'string' ? body.client.name.trim() : '';
    const documentType = body.client.document_type;
    if (!name) return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    if (!isDocumentType(documentType)) {
      return res.status(400).json({ error: 'Tipo de documento deve ser CPF ou CNPJ.' });
    }
    if (typeof body.client.document_number !== 'string') {
      return res.status(400).json({ error: 'CPF/CNPJ é obrigatório.' });
    }
    const documentNumber = normalizeDocument(documentType, body.client.document_number);
    if (!isValidDocument(documentType, documentNumber)) {
      return res.status(400).json({ error: `${documentType} inválido.` });
    }
    client = {
      mode: 'new',
      name,
      document_type: documentType,
      document_number: documentNumber
    };
  } else {
    return res.status(400).json({ error: 'Escolha um cliente existente ou cadastre um novo.' });
  }

  const plantName = typeof body.plant.name === 'string' ? body.plant.name.trim() : '';
  if (!plantName) return res.status(400).json({ error: 'Nome da planta/projeto é obrigatório.' });
  const saleDate = body.plant.sale_date;
  if (!isValidIsoDate(saleDate)) {
    return res.status(400).json({ error: 'Data da venda inválida (use YYYY-MM-DD).' });
  }

  return createAndRespond({
    mode: 'new_plant',
    client,
    plant: { name: plantName, sale_date: saleDate },
    inverters
  }, res);
}
