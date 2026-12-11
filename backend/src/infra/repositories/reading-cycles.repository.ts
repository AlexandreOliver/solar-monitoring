import { db } from '../database';

export type ReadingCycleStatus = 'open' | 'completed';
export type ReadingCycleType = 'initial' | 'followup';

export function findReadingCycles(inverterId?: number, status?: string) {
  let sql = `
    SELECT rc.id, rc.inverter_id, rc.cycle_number, rc.cycle_type,
      rc.started_at, rc.completed_at, rc.status, rc.source_followup_id,
      rc.created_at,
      i.manufacturer, i.model, i.serial_number,
      p.activation_date,
      (SELECT COUNT(*) FROM readings r
       WHERE r.cycle_id = rc.id AND r.cycle_day IS NOT NULL) AS recorded_days
    FROM reading_cycles rc
    JOIN inverters i ON i.id = rc.inverter_id
    JOIN plants p ON p.id = i.plant_id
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

  sql += ' ORDER BY rc.inverter_id ASC, rc.cycle_number ASC';
  return db.prepare(sql).all(...params);
}

export interface ReadingCycleRecord {
  id: number;
  inverter_id: number;
  cycle_number: number;
  cycle_type: ReadingCycleType;
  started_at: string;
  completed_at: string | null;
  status: ReadingCycleStatus;
  source_followup_id: number | null;
  created_at: string;
}

export function findOpenReadingCycle(inverterId: number): ReadingCycleRecord | undefined {
  return db.prepare(`
    SELECT * FROM reading_cycles
    WHERE inverter_id = ? AND status = 'open'
    ORDER BY cycle_number DESC
    LIMIT 1
  `).get(inverterId) as ReadingCycleRecord | undefined;
}

export function findReadingCycleById(id: number): ReadingCycleRecord | undefined {
  return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(id) as ReadingCycleRecord | undefined;
}

export function ensureInitialReadingCycle(inverterId: number, startedAt: string) {
  const existing = db.prepare(`
    SELECT id FROM reading_cycles
    WHERE inverter_id = ? AND cycle_number = 1
  `).get(inverterId);
  if (existing) return existing;

  const result = db.prepare(`
    INSERT INTO reading_cycles (
      inverter_id, cycle_number, cycle_type, started_at, status
    ) VALUES (?, 1, 'initial', ?, 'open')
  `).run(inverterId, startedAt);
  return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(result.lastInsertRowid);
}

export function createReadingCycle(input: {
  inverterId: number;
  startedAt: string;
  cycleType: ReadingCycleType;
  sourceFollowupId?: number;
}) {
  const create = db.transaction(() => {
    const existingOpen = findOpenReadingCycle(input.inverterId);
    if (existingOpen) {
      throw new Error('Já existe um ciclo aberto para este inversor. Conclua ou desative o ciclo atual antes de iniciar outro.');
    }

    const inverter = db.prepare(`
      SELECT i.id, i.status, p.activation_date
      FROM inverters i
      JOIN plants p ON p.id = i.plant_id
      WHERE i.id = ?
    `).get(input.inverterId) as { id: number; status: string; activation_date: string | null } | undefined;
    if (!inverter) throw new Error('Inversor não encontrado.');
    if (inverter.status !== 'active') throw new Error('Ciclos adicionais só podem ser iniciados para inversores ativos.');

    const last = db.prepare(`
      SELECT cycle_number FROM reading_cycles
      WHERE inverter_id = ?
      ORDER BY cycle_number DESC
      LIMIT 1
    `).get(input.inverterId) as { cycle_number: number } | undefined;
    const cycleNumber = (last?.cycle_number ?? 0) + 1;

    const result = db.prepare(`
      INSERT INTO reading_cycles (
        inverter_id, cycle_number, cycle_type, started_at, status, source_followup_id
      ) VALUES (?, ?, ?, ?, 'open', ?)
    `).run(
      input.inverterId,
      cycleNumber,
      input.cycleType,
      input.startedAt,
      input.sourceFollowupId ?? null
    );

    return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(result.lastInsertRowid);
  });
  return create();
}

export function completeReadingCycle(id: number) {
  return db.transaction(() => {
    const recordedDays = db.prepare(`
      SELECT COUNT(DISTINCT cycle_day) AS count
      FROM readings
      WHERE cycle_id = ? AND cycle_day BETWEEN 1 AND 7
    `).get(id) as { count: number };
    if (recordedDays.count !== 7) return null;

    const result = db.prepare(`
      UPDATE reading_cycles
      SET status = 'completed', completed_at = date('now')
      WHERE id = ? AND status = 'open'
    `).run(id);
    if (result.changes === 0) return undefined;
    return db.prepare('SELECT * FROM reading_cycles WHERE id = ?').get(id);
  })();
}
