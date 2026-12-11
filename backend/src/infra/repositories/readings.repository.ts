import { db } from '../database';
import {
  ClientReadingRecord,
  ReadingRecord,
  ReadingScheduleSource,
  ReadingIntervalUnit,
  ReadingScheduleType,
  readingStageForCycle
} from '../../domain/monitoring';

type ReadingWithCycle = Omit<ReadingRecord, 'stage'> & {
  interval_value: number;
  interval_unit: ReadingIntervalUnit;
};

function mapReadingStage<T extends ReadingWithCycle>(reading: T): T & { stage: string } {
  return {
    ...reading,
    stage: readingStageForCycle(
      reading.schedule_type,
      reading.interval_value,
      reading.interval_unit,
      reading.cycle_step
    )
  };
}

export function findReadings(filters: {
  clientId?: string | number;
  inverterId?: number;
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
      r.expected_kwh,
      r.actual_kwh,
      r.observations,
      r.cycle_id,
      r.cycle_step,
      rc.cycle_number,
      rc.schedule_type,
      rc.interval_value,
      rc.interval_unit
    FROM readings r
    JOIN reading_cycles rc ON rc.id = r.cycle_id
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    WHERE 1=1
  `;
  const params: Array<string | number> = [];

  if (filters.clientId && filters.clientId !== 'ALL') {
    sql += ' AND c.id = ?';
    params.push(Number(filters.clientId));
  }
  if (filters.inverterId !== undefined) {
    sql += ' AND i.id = ?';
    params.push(filters.inverterId);
  }

  sql += ' ORDER BY r.reading_date DESC, r.id DESC';
  const rows = db.prepare(sql).all(...params) as ReadingWithCycle[];
  return rows
    .map(mapReadingStage)
    .filter((reading) => !filters.stage || filters.stage === 'ALL' || reading.stage === filters.stage);
}

export function findReadingsForInverterSummaries(): ClientReadingRecord[] {
  const rows = db.prepare(`
    SELECT r.id, r.inverter_id, r.reading_date, r.expected_kwh, r.actual_kwh,
      r.cycle_step, rc.cycle_number, rc.schedule_type, rc.interval_value, rc.interval_unit,
      (SELECT MAX(daily_cycle.cycle_number)
       FROM reading_cycles daily_cycle
       WHERE daily_cycle.inverter_id = r.inverter_id
         AND daily_cycle.schedule_type = 'daily') AS latest_daily_cycle_number
    FROM readings r
    JOIN reading_cycles rc ON rc.id = r.cycle_id
  `).all() as Array<{
    id: number;
    inverter_id: number;
    reading_date: string;
    expected_kwh: number;
    actual_kwh: number;
    cycle_step: number;
    cycle_number: number;
    schedule_type: ReadingScheduleType;
    interval_value: number;
    interval_unit: ReadingIntervalUnit;
    latest_daily_cycle_number: number | null;
  }>;
  return rows.map((reading) => ({
    id: reading.id,
    inverter_id: reading.inverter_id,
    reading_date: reading.reading_date,
    stage: readingStageForCycle(
      reading.schedule_type,
      reading.interval_value,
      reading.interval_unit,
      reading.cycle_step
    ),
    expected_kwh: reading.expected_kwh,
    actual_kwh: reading.actual_kwh,
    cycle_number: reading.cycle_number,
    cycle_step: reading.cycle_step,
    schedule_type: reading.schedule_type,
    latest_daily_cycle_number: reading.latest_daily_cycle_number
  }));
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
      rc.id AS cycle_id,
      rc.cycle_number,
      rc.schedule_type,
      rc.started_at,
      rc.interval_value,
      rc.interval_unit,
      rc.reading_count,
      r.cycle_step AS recorded_step
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    LEFT JOIN reading_cycles rc
      ON rc.inverter_id = i.id AND rc.status = 'open'
    LEFT JOIN readings r ON r.cycle_id = rc.id
    WHERE i.status = 'active' AND p.activation_date IS NOT NULL
    ORDER BY i.id, rc.cycle_number, r.cycle_step
  `).all() as ReadingScheduleSource[];
}

export function findReadingById(id: number): (ReadingRecord & {
  activation_date: string | null;
  interval_value: number;
  interval_unit: ReadingIntervalUnit;
}) | undefined {
  const row = db.prepare(`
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
      r.expected_kwh,
      r.actual_kwh,
      r.observations,
      r.cycle_id,
      r.cycle_step,
      rc.cycle_number,
      rc.schedule_type,
      rc.interval_value,
      rc.interval_unit
    FROM readings r
    JOIN reading_cycles rc ON rc.id = r.cycle_id
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    WHERE r.id = ?
  `).get(id) as ReadingWithCycle & { activation_date: string | null } | undefined;
  return row ? mapReadingStage(row) : undefined;
}

export function insertReading(input: {
  inverter_id: number;
  reading_date: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  cycle_id: number;
  cycle_step: number;
}): number {
  const result = db.prepare(`
    INSERT INTO readings (
      inverter_id, reading_date, expected_kwh, actual_kwh, observations,
      cycle_id, cycle_step
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    input.inverter_id,
    input.reading_date,
    input.expected_kwh,
    input.actual_kwh,
    input.observations,
    input.cycle_id,
    input.cycle_step
  );
  return Number(result.lastInsertRowid);
}

export function updateReading(input: {
  id: number;
  reading_date: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  cycle_id: number;
  cycle_step: number;
}): number {
  return db.prepare(`
    UPDATE readings
    SET reading_date = ?, expected_kwh = ?, actual_kwh = ?, observations = ?,
      cycle_id = ?, cycle_step = ?
    WHERE id = ?
  `).run(
    input.reading_date,
    input.expected_kwh,
    input.actual_kwh,
    input.observations,
    input.cycle_id,
    input.cycle_step,
    input.id
  ).changes;
}

export function deleteReadingById(id: number): number {
  return db.prepare('DELETE FROM readings WHERE id = ?').run(id).changes;
}
