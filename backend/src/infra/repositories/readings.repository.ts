import { db } from '../database';
import {
  ClientReadingRecord,
  ReadingRecord,
  ReadingScheduleSource
} from '../../domain/monitoring';

export function findReadings(filters: {
  clientId?: string | number;
  stage?: string;
}): ReadingRecord[] {
  let sql = `
    SELECT
      r.id,
      r.inverter_id,
      c.id AS client_id,
      c.name AS client_name,
      p.id AS plant_id,
      p.name AS plant_name,
      i.manufacturer,
      i.model AS inverter_model,
      i.serial_number,
      i.dc_capacity_kwp,
      r.reading_date,
      r.stage,
      r.expected_kwh,
      r.actual_kwh,
      r.observations,
      r.cycle_id,
      r.cycle_day,
      rc.cycle_number
    FROM readings r
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    LEFT JOIN reading_cycles rc ON rc.id = r.cycle_id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (filters.clientId && filters.clientId !== 'ALL') {
    sql += ' AND c.id = ?';
    params.push(Number(filters.clientId));
  }
  if (filters.stage && filters.stage !== 'ALL') {
    sql += ' AND r.stage = ?';
    params.push(filters.stage);
  }

  sql += ' ORDER BY r.reading_date DESC, r.id DESC';
  return db.prepare(sql).all(...params) as ReadingRecord[];
}

export function findReadingsForInverterSummaries(): ClientReadingRecord[] {
  return db.prepare(`
    SELECT id, inverter_id, reading_date, stage, expected_kwh, actual_kwh
    FROM readings
  `).all() as ClientReadingRecord[];
}

export function findReadingScheduleSources(): ReadingScheduleSource[] {
  return db.prepare(`
    SELECT
      c.id AS client_id,
      c.name AS client_name,
      p.id AS plant_id,
      p.name AS plant_name,
      p.activation_date,
      i.id AS inverter_id,
      i.manufacturer,
      i.model,
      i.serial_number,
      r.stage AS recorded_stage,
      rc.id AS cycle_id,
      rc.cycle_number
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    LEFT JOIN reading_cycles rc
      ON rc.inverter_id = i.id AND rc.cycle_type = 'initial'
    LEFT JOIN readings r
      ON r.inverter_id = i.id AND r.cycle_id = rc.id
    WHERE i.status = 'active' AND p.activation_date IS NOT NULL
    ORDER BY i.id, r.stage
  `).all() as ReadingScheduleSource[];
}

export function findReadingById(id: number): (ReadingRecord & {
  activation_date: string | null;
}) | undefined {
  return db.prepare(`
    SELECT
      r.id,
      r.inverter_id,
      c.id AS client_id,
      c.name AS client_name,
      p.id AS plant_id,
      p.name AS plant_name,
      p.activation_date,
      i.manufacturer,
      i.model AS inverter_model,
      i.serial_number,
      i.dc_capacity_kwp,
      r.reading_date,
      r.stage,
      r.expected_kwh,
      r.actual_kwh,
      r.observations,
      r.cycle_id,
      r.cycle_day,
      rc.cycle_number
    FROM readings r
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    LEFT JOIN reading_cycles rc ON rc.id = r.cycle_id
    WHERE r.id = ?
  `).get(id) as (ReadingRecord & { activation_date: string | null }) | undefined;
}

export function insertReading(input: {
  inverter_id: number;
  reading_date: string;
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  cycle_id?: number;
  cycle_day?: number;
}): number {
  const result = db.prepare(`
    INSERT INTO readings (
      inverter_id, reading_date, stage, expected_kwh, actual_kwh, observations,
      cycle_id, cycle_day
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.inverter_id,
    input.reading_date,
    input.stage,
    input.expected_kwh,
    input.actual_kwh,
    input.observations,
    input.cycle_id ?? null,
    input.cycle_day ?? null
  );
  return Number(result.lastInsertRowid);
}

export function updateReading(input: {
  id: number;
  reading_date: string;
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  cycle_id?: number;
  cycle_day?: number;
}): number {
  return db.prepare(`
    UPDATE readings
    SET reading_date = ?, stage = ?, expected_kwh = ?, actual_kwh = ?, observations = ?,
      cycle_id = ?, cycle_day = ?
    WHERE id = ?
  `).run(
    input.reading_date,
    input.stage,
    input.expected_kwh,
    input.actual_kwh,
    input.observations,
    input.cycle_id ?? null,
    input.cycle_day ?? null,
    input.id
  ).changes;
}

export function deleteReadingById(id: number): number {
  return db.prepare('DELETE FROM readings WHERE id = ?').run(id).changes;
}
