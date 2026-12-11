import { Request, Response } from 'express';
import { InverterStatus } from '../domain/monitoring';
import { findPlantById } from '../infra/repositories/plants.repository';
import {
  findAllInverters,
  findInverterById,
  insertInverter,
  updateInverterDetails,
  updateInverterStatus
} from '../infra/repositories/inverters.repository';
import { syncAllInverterFollowups } from '../infra/repositories/followups.repository';
import { ensureInitialReadingCycles } from '../infra/repositories/reading-cycles.repository';

const validStatuses: InverterStatus[] = ['planned', 'installed', 'active', 'decommissioned'];

export function listInverters(_req: Request, res: Response) {
  try {
    return res.json(findAllInverters());
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: 'Erro ao buscar inversores.' });
  }
}

export function createInverter(req: Request, res: Response) {
  try {
    const plantId = Number(req.body.plant_id);
    const { manufacturer, model } = req.body;
    const serialNumber =
      typeof req.body.serial_number === 'string' ? req.body.serial_number.trim() || null : null;
    const capacity = Number(req.body.dc_capacity_kwp);
    const status = req.body.status as InverterStatus;

    if (!Number.isSafeInteger(plantId) || plantId <= 0) {
      return res.status(400).json({ error: 'Selecione uma planta válida.' });
    }
    if (!findPlantById(plantId)) return res.status(404).json({ error: 'Planta não encontrada.' });
    if (typeof manufacturer !== 'string' || !manufacturer.trim()) {
      return res.status(400).json({ error: 'Fabricante do inversor é obrigatório.' });
    }
    if (typeof model !== 'string' || !model.trim()) {
      return res.status(400).json({ error: 'Modelo do inversor é obrigatório.' });
    }
    if (!Number.isFinite(capacity) || capacity <= 0) {
      return res.status(400).json({ error: 'Potência DC (kWp) deve ser maior que zero.' });
    }
    if (status !== 'planned' && status !== 'installed') {
      return res.status(400).json({ error: 'Um novo inversor deve ser planejado ou instalado.' });
    }
    if (status === 'installed' && !serialNumber) {
      return res.status(400).json({ error: 'SN é obrigatório para inversor instalado.' });
    }

    const created = insertInverter({
      plant_id: plantId,
      manufacturer: manufacturer.trim(),
      model: model.trim(),
      serial_number: serialNumber,
      dc_capacity_kwp: capacity,
      status
    });
    return res.status(201).json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao cadastrar inversor.';
    if (message.includes('unique_inverter_manufacturer_serial') || message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um inversor com esse fabricante e SN.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao cadastrar inversor.' });
  }
}

export function changeInverterStatus(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const targetStatus = req.body.status as InverterStatus;
    if (!validStatuses.includes(targetStatus)) {
      return res.status(400).json({ error: 'Status de inversor inválido.' });
    }
    const inverter = findInverterById(id);
    if (!inverter) return res.status(404).json({ error: 'Inversor não encontrado.' });

    const serialNumber =
      typeof req.body.serial_number === 'string'
        ? req.body.serial_number.trim() || null
        : inverter.serial_number;
    if (targetStatus === 'installed' && !serialNumber) {
      return res.status(400).json({ error: 'SN é obrigatório para inversor instalado.' });
    }

    const allowed =
      (inverter.status === 'planned' && targetStatus === 'installed') ||
      (inverter.status === 'installed' &&
        (targetStatus === 'active' || targetStatus === 'decommissioned')) ||
      (inverter.status === 'active' && targetStatus === 'decommissioned');
    if (!allowed) {
      return res.status(409).json({
        error: `Transição de status não permitida: ${inverter.status} para ${targetStatus}.`
      });
    }
    if (targetStatus === 'active' && !inverter.activation_date) {
      return res.status(409).json({ error: 'Ative a planta antes de ativar o inversor.' });
    }

    const updated = updateInverterStatus({
      id,
      status: targetStatus,
      serial_number: serialNumber
    });
    if (targetStatus === 'active') {
      ensureInitialReadingCycles(id, inverter.activation_date as string);
    }
    syncAllInverterFollowups();
    return res.json(updated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar inversor.';
    if (message.includes('unique_inverter_manufacturer_serial') || message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um inversor com esse fabricante e SN.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao atualizar inversor.' });
  }
}

export function editInverter(req: Request, res: Response) {
  try {
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID inválido.' });
    }
    const inverter = findInverterById(id);
    if (!inverter) return res.status(404).json({ error: 'Inversor não encontrado.' });

    const { manufacturer, model } = req.body;
    const serialNumber =
      typeof req.body.serial_number === 'string'
        ? req.body.serial_number.trim() || null
        : inverter.serial_number;
    const capacity = Number(req.body.dc_capacity_kwp);

    if (typeof manufacturer !== 'string' || !manufacturer.trim()) {
      return res.status(400).json({ error: 'Fabricante do inversor é obrigatório.' });
    }
    if (typeof model !== 'string' || !model.trim()) {
      return res.status(400).json({ error: 'Modelo do inversor é obrigatório.' });
    }
    if (!Number.isFinite(capacity) || capacity <= 0) {
      return res.status(400).json({ error: 'Potência DC (kWp) deve ser maior que zero.' });
    }
    if (inverter.status !== 'planned' && !serialNumber) {
      return res.status(400).json({ error: 'SN é obrigatório para inversor instalado.' });
    }

    const updated = updateInverterDetails({
      id,
      manufacturer: manufacturer.trim(),
      model: model.trim(),
      serial_number: serialNumber,
      dc_capacity_kwp: capacity
    });
    return res.json(updated);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao atualizar inversor.';
    if (message.includes('unique_inverter_manufacturer_serial') || message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um inversor com esse fabricante e SN.' });
    }
    console.error(err);
    return res.status(500).json({ error: 'Erro ao atualizar inversor.' });
  }
}
