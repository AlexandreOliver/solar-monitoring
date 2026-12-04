import { db } from '../database';
import { ClientRecord, ClientReadingRecord } from '../../domain/monitoring';

export function findAllClients(): ClientRecord[] {
  return db.prepare(`
    SELECT id, name, sale_date, capacity_kwp, activation_date, inverter_model, notes, created_at
    FROM clients
    ORDER BY name ASC
  `).all() as ClientRecord[];
}

export function findReadingsForClientSummaries(): ClientReadingRecord[] {
  return db.prepare(`
    SELECT id, client_id, reading_date, stage, expected_kwh, actual_kwh
    FROM readings
  `).all() as ClientReadingRecord[];
}

export function insertClient(input: {
  name: string;
  sale_date: string;
  capacity_kwp: number;
  activation_date: string;
  inverter_model: string;
  notes: string;
}) {
  const result = db.prepare(`
    INSERT INTO clients (name, sale_date, capacity_kwp, activation_date, inverter_model, notes)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    input.name,
    input.sale_date,
    input.capacity_kwp,
    input.activation_date,
    input.inverter_model,
    input.notes
  );
  return db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
}

export function deleteClientById(id: number): number {
  return db.prepare('DELETE FROM clients WHERE id = ?').run(id).changes;
}
