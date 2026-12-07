import { db } from '../database';
import { InverterRecord, InverterStatus } from '../../domain/monitoring';

export interface InverterWithPlant extends InverterRecord {
  activation_date: string | null;
}

export function findAllInverters(): InverterRecord[] {
  return db.prepare(`
    SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
    FROM inverters
    ORDER BY id ASC
  `).all() as InverterRecord[];
}

export function findInverterById(id: number): InverterWithPlant | undefined {
  return db.prepare(`
    SELECT i.id, i.plant_id, i.manufacturer, i.model, i.serial_number,
      i.dc_capacity_kwp, i.status, i.created_at, p.activation_date
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    WHERE i.id = ?
  `).get(id) as InverterWithPlant | undefined;
}

export function insertInverter(input: {
  plant_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
  status: InverterStatus;
}): InverterRecord {
  const result = db.prepare(`
    INSERT INTO inverters (
      plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status
    ) VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    input.plant_id,
    input.manufacturer,
    input.model,
    input.serial_number,
    input.dc_capacity_kwp,
    input.status
  );
  return db.prepare(`
    SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
    FROM inverters WHERE id = ?
  `).get(result.lastInsertRowid) as InverterRecord;
}

export function updateInverterStatus(input: {
  id: number;
  status: InverterStatus;
  serial_number: string | null;
}): InverterRecord | undefined {
  db.prepare(`
    UPDATE inverters SET status = ?, serial_number = ? WHERE id = ?
  `).run(input.status, input.serial_number, input.id);
  return db.prepare(`
    SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
    FROM inverters WHERE id = ?
  `).get(input.id) as InverterRecord | undefined;
}

export function updateInverterDetails(input: {
  id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
}): InverterRecord | undefined {
  db.prepare(`
    UPDATE inverters
    SET manufacturer = ?, model = ?, serial_number = ?, dc_capacity_kwp = ?
    WHERE id = ?
  `).run(
    input.manufacturer,
    input.model,
    input.serial_number,
    input.dc_capacity_kwp,
    input.id
  );
  return db.prepare(`
    SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
    FROM inverters WHERE id = ?
  `).get(input.id) as InverterRecord | undefined;
}

export function findActiveInverterForReading(id: number): (InverterWithPlant & {
  client_id: number;
  client_name: string;
  plant_name: string;
}) | undefined {
  return db.prepare(`
    SELECT i.id, i.plant_id, i.manufacturer, i.model, i.serial_number,
      i.dc_capacity_kwp, i.status, i.created_at, p.activation_date,
      p.name AS plant_name, c.id AS client_id, c.name AS client_name
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    WHERE i.id = ? AND i.status = 'active'
  `).get(id) as
    | (InverterWithPlant & { client_id: number; client_name: string; plant_name: string })
    | undefined;
}
