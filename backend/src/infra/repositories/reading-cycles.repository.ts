import { db } from '../database';
import {
  ReadingIntervalUnit,
  ReadingScheduleType
} from '../../domain/monitoring';

export type ReadingCycleStatus = 'open' | 'completed';
export type ReadingCycleType = 'initial' | 'followup';

const cycleSettings: Record<ReadingScheduleType, {
  interval_value: number;
  interval_unit: ReadingIntervalUnit;
  reading_count: number;
}> = {
  daily: { interval_value: 1, interval_unit: 'day', reading_count: 7 },
  semiannual: { interval_value: 6, interval_unit: 'month', reading_count: 2 }
};

export interface ReadingCycleRecord {
  id: number;
  inverter_id: number;
  cycle_number: number;
  cycle_type: ReadingCycleType;
  schedule_type: ReadingScheduleType;
  interval_value: number;
  interval_unit: ReadingIntervalUnit;
  reading_count: number;
  started_at: string;
  completed_at: string | null;
  status: ReadingCycleStatus;
  source_followup_id: number | null;
  created_at: string;
}

export function findReadingCycles(
  inverterId?: number,
  status?: string,
  scheduleType?: ReadingScheduleType
) {
  let sql = `
    SELECT rc.id, rc.inverter_id, rc.cycle_number, rc.cycle_type,
      rc.schedule_type, rc.interval_value, rc.interval_unit, rc.reading_count,
      rc.started_at, rc.completed_at, rc.status, rc.source_followup_id,
      rc.created_at,
      (SELECT COUNT(*) FROM readings r
       WHERE r.cycle_id = rc.id) AS recorded_readings
    FROM reading_cycles rc
    WHERE 1=1
  `;
  const params: Array<number | string> = [];

  if (inverterId) {
    sql += ' AND rc.inverter_id = ?';
    params.push(inverterId);
  }
  if (status && status !== 'ALL') {
    sql += ' AND rc.status = ?';
    params.push(status);
  }
  if (scheduleType) {
    sql += ' AND rc.schedule_type = ?';
    params.push(scheduleType);
  }

  sql += ' ORDER BY rc.inverter_id ASC, rc.cycle_number ASC';
  return db.prepare(sql).all(...params);
}

export function findOpenReadingCycle(
  inverterId: number,
  scheduleType: ReadingScheduleType = 'daily'
): ReadingCycleRecord | undefined {
  return db.prepare(`
    SELECT * FROM reading_cycles
    WHERE inverter_id = ? AND schedule_type = ? AND status = 'open'
    ORDER BY cycle_number DESC
    LIMIT 1
  `).get(inverterId, scheduleType) as ReadingCycleRecord | undefined;
}

export function findReadingCycleById(id: number): ReadingCycleRecord | undefined {
  return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(id) as ReadingCycleRecord | undefined;
}

function insertCycle(input: {
  inverterId: number;
  startedAt: string;
  cycleType: ReadingCycleType;
  scheduleType: ReadingScheduleType;
  sourceFollowupId?: number;
}) {
  const last = db.prepare(`
    SELECT cycle_number FROM reading_cycles
    WHERE inverter_id = ?
    ORDER BY cycle_number DESC
    LIMIT 1
  `).get(input.inverterId) as { cycle_number: number } | undefined;
  const cycleNumber = (last?.cycle_number ?? 0) + 1;
  const settings = cycleSettings[input.scheduleType];
  const result = db.prepare(`
    INSERT INTO reading_cycles (
      inverter_id, cycle_number, cycle_type, schedule_type, interval_value,
      interval_unit, reading_count, started_at, status, source_followup_id
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
  `).run(
    input.inverterId,
    cycleNumber,
    input.cycleType,
    input.scheduleType,
    settings.interval_value,
    settings.interval_unit,
    settings.reading_count,
    input.startedAt,
    input.sourceFollowupId ?? null
  );
  return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(result.lastInsertRowid);
}

function ensureCycle(input: {
  inverterId: number;
  startedAt: string;
  cycleType: ReadingCycleType;
  scheduleType: ReadingScheduleType;
}) {
  const existing = db.prepare(`
    SELECT id FROM reading_cycles
    WHERE inverter_id = ? AND cycle_type = ? AND schedule_type = ?
    ORDER BY cycle_number ASC
    LIMIT 1
  `).get(input.inverterId, input.cycleType, input.scheduleType) as { id: number } | undefined;
  if (existing) return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(existing.id);
  return insertCycle(input);
}

export function ensureInitialReadingCycles(inverterId: number, startedAt: string) {
  return db.transaction(() => {
    const dailyCycle = ensureCycle({
      inverterId,
      startedAt,
      cycleType: 'initial',
      scheduleType: 'daily'
    });
    const semiannualCycle = ensureCycle({
      inverterId,
      startedAt,
      cycleType: 'initial',
      scheduleType: 'semiannual'
    });
    return { daily: dailyCycle, semiannual: semiannualCycle };
  })();
}

export function createReadingCycle(input: {
  inverterId: number;
  startedAt: string;
  cycleType: ReadingCycleType;
  scheduleType?: ReadingScheduleType;
  sourceFollowupId?: number;
}) {
  const create = db.transaction(() => {
    const scheduleType = input.scheduleType ?? 'daily';
    const existingOpen = findOpenReadingCycle(input.inverterId, scheduleType);
    if (existingOpen) {
      throw new Error('Já existe um ciclo aberto para este inversor e tipo de leitura. Conclua o ciclo atual antes de iniciar outro.');
    }

    const inverter = db.prepare(`
      SELECT i.id, i.status, p.activation_date
      FROM inverters i
      JOIN plants p ON p.id = i.plant_id
      WHERE i.id = ?
    `).get(input.inverterId) as { id: number; status: string; activation_date: string | null } | undefined;
    if (!inverter) throw new Error('Inversor não encontrado.');
    if (inverter.status !== 'active') throw new Error('Ciclos adicionais só podem ser iniciados para inversores ativos.');

    return insertCycle({ ...input, scheduleType });
  });
  return create();
}

export function completeReadingCycle(id: number) {
  return db.transaction(() => {
    const cycle = findReadingCycleById(id);
    if (!cycle) return undefined;
    const recorded = db.prepare(`
      SELECT COUNT(DISTINCT cycle_step) AS count
      FROM readings
      WHERE cycle_id = ? AND cycle_step BETWEEN 1 AND ?
    `).get(id, cycle.reading_count) as { count: number };
    if (recorded.count !== cycle.reading_count) return null;

    const result = db.prepare(`
      UPDATE reading_cycles
      SET status = 'completed', completed_at = COALESCE(completed_at, date('now'))
      WHERE id = ? AND status = 'open'
    `).run(id);
    if (result.changes === 0) return undefined;
    return findReadingCycleById(id);
  })();
}

export function syncReadingCycleStatus(id: number): void {
  const cycle = findReadingCycleById(id);
  if (!cycle) return;
  const recorded = db.prepare(`
    SELECT COUNT(DISTINCT cycle_step) AS count
    FROM readings
    WHERE cycle_id = ? AND cycle_step BETWEEN 1 AND ?
  `).get(id, cycle.reading_count) as { count: number };

  if (recorded.count === cycle.reading_count) {
    db.prepare(`
      UPDATE reading_cycles
      SET status = 'completed', completed_at = COALESCE(completed_at, date('now'))
      WHERE id = ?
    `).run(id);
    return;
  }
  if (cycle.status === 'completed') {
    const anotherOpenCycle = db.prepare(`
      SELECT 1 FROM reading_cycles
      WHERE inverter_id = ? AND schedule_type = ? AND status = 'open' AND id <> ?
      LIMIT 1
    `).get(cycle.inverter_id, cycle.schedule_type, id);
    if (!anotherOpenCycle) {
      db.prepare(`
        UPDATE reading_cycles
        SET status = 'open', completed_at = NULL
        WHERE id = ?
      `).run(id);
    }
  }
}
