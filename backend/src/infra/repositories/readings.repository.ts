import { db } from '../database';
import { ReadingRecord } from '../../domain/monitoring';

export function findClientForReading(id: number): { id: number; capacity_kwp: number } | undefined {
  return db.prepare('SELECT id, capacity_kwp FROM clients WHERE id = ?').get(id) as
    | { id: number; capacity_kwp: number }
    | undefined;
}

export function findReadings(filters: {
  clientId?: string | number;
  stage?: string;
}): ReadingRecord[] {
  let sql = `
    SELECT
      r.id,
      r.client_id,
      c.name AS client_name,
      c.capacity_kwp,
      r.reading_date,
      r.stage,
      r.expected_kwh,
      r.actual_kwh,
      r.observations,
      r.created_at
    FROM readings r
    JOIN clients c ON c.id = r.client_id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (filters.clientId && filters.clientId !== 'ALL') {
    sql += ' AND r.client_id = ?';
    params.push(Number(filters.clientId));
  }
  if (filters.stage && filters.stage !== 'ALL') {
    sql += ' AND r.stage = ?';
    params.push(filters.stage);
  }

  sql += ' ORDER BY r.reading_date DESC, r.id DESC';
  return db.prepare(sql).all(...params) as ReadingRecord[];
}

export function insertReading(input: {
  client_id: number;
  reading_date: string;
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
}): number {
  const result = db.prepare(`
    INSERT INTO readings (client_id, reading_date, stage, expected_kwh, actual_kwh, observations)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(
    input.client_id,
    input.reading_date,
    input.stage,
    input.expected_kwh,
    input.actual_kwh,
    input.observations
  );
  return Number(result.lastInsertRowid);
}

export function deleteReadingById(id: number): number {
  return db.prepare('DELETE FROM readings WHERE id = ?').run(id).changes;
}
