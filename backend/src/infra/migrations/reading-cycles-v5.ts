import Database from 'better-sqlite3';

type ScheduleType = 'daily' | 'semiannual';

interface LegacyReading {
  id: number;
  inverter_id: number;
  reading_date: string;
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  created_at: string;
  cycle_id: number | null;
  cycle_day: number | null;
  activation_date: string | null;
}

const scheduleSettings: Record<ScheduleType, {
  interval_value: number;
  interval_unit: 'day' | 'month';
  reading_count: number;
}> = {
  daily: { interval_value: 1, interval_unit: 'day', reading_count: 7 },
  semiannual: { interval_value: 6, interval_unit: 'month', reading_count: 2 }
};

function addMonths(value: string, months: number): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  const day = date.getUTCDate();
  date.setUTCDate(1);
  date.setUTCMonth(date.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
  date.setUTCDate(Math.min(day, lastDay));
  return date.toISOString().slice(0, 10);
}

export function migrateReadingCyclesV5(db: Database.Database): void {
  db.exec(`
    ALTER TABLE reading_cycles
      ADD COLUMN schedule_type TEXT NOT NULL DEFAULT 'daily'
        CHECK (schedule_type IN ('daily', 'semiannual'));
    ALTER TABLE reading_cycles
      ADD COLUMN interval_value INTEGER NOT NULL DEFAULT 1 CHECK (interval_value > 0);
    ALTER TABLE reading_cycles
      ADD COLUMN interval_unit TEXT NOT NULL DEFAULT 'day'
        CHECK (interval_unit IN ('day', 'month'));
    ALTER TABLE reading_cycles
      ADD COLUMN reading_count INTEGER NOT NULL DEFAULT 7 CHECK (reading_count > 0);

    DROP INDEX IF EXISTS unique_open_cycle_per_inverter;
    CREATE UNIQUE INDEX unique_open_cycle_per_inverter_schedule
      ON reading_cycles (inverter_id, schedule_type)
      WHERE status = 'open';
  `);

  const createCycle = db.prepare(`
    INSERT INTO reading_cycles (
      inverter_id, cycle_number, cycle_type, started_at, status, source_followup_id,
      schedule_type, interval_value, interval_unit, reading_count, completed_at
    )
    VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      CASE WHEN ? = 'completed' THEN date('now') ELSE NULL END
    )
  `);
  const nextCycleNumber = db.prepare(`
    SELECT COALESCE(MAX(cycle_number), 0) + 1 AS next_cycle_number
    FROM reading_cycles WHERE inverter_id = ?
  `);
  const findCycle = db.prepare(`
    SELECT id FROM reading_cycles
    WHERE inverter_id = ? AND schedule_type = ?
    ORDER BY cycle_number ASC
    LIMIT 1
  `);
  const cycleIds = new Map<string, number>();
  const duplicateSteps = new Set<string>();

  function getOrCreateCycle(
    inverterId: number,
    scheduleType: ScheduleType,
    startedAt: string,
    cycleType: 'initial' | 'followup' = 'initial',
    status: 'open' | 'completed' = 'open'
  ): number {
    const key = `${inverterId}:${scheduleType}`;
    const cachedId = cycleIds.get(key);
    if (cachedId) return cachedId;

    const existing = findCycle.get(inverterId, scheduleType) as { id: number } | undefined;
    if (existing) {
      cycleIds.set(key, existing.id);
      return existing.id;
    }

    const settings = scheduleSettings[scheduleType];
    const cycleNumber = (nextCycleNumber.get(inverterId) as { next_cycle_number: number }).next_cycle_number;
    const result = createCycle.run(
      inverterId,
      cycleNumber,
      cycleType,
      startedAt,
      status,
      null,
      scheduleType,
      settings.interval_value,
      settings.interval_unit,
      settings.reading_count,
      status
    );
    const id = Number(result.lastInsertRowid);
    cycleIds.set(key, id);
    return id;
  }

  const activeInverters = db.prepare(`
    SELECT i.id AS inverter_id, p.activation_date
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    WHERE i.status = 'active' AND p.activation_date IS NOT NULL
  `).all() as Array<{ inverter_id: number; activation_date: string }>;

  for (const inverter of activeInverters) {
    getOrCreateCycle(inverter.inverter_id, 'semiannual', inverter.activation_date);
  }

  const legacyReadings = db.prepare(`
    SELECT r.id, r.inverter_id, r.reading_date, r.stage, r.expected_kwh,
      r.actual_kwh, r.observations, r.created_at, r.cycle_id, r.cycle_day,
      p.activation_date
    FROM readings r
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    ORDER BY r.id
  `).all() as LegacyReading[];

  const migratedReadings = legacyReadings.map((reading) => {
    const dailyStage = /^Dia ([1-7])$/.exec(reading.stage);
    const scheduleType: ScheduleType = dailyStage ? 'daily' : 'semiannual';
    const step = dailyStage
      ? reading.cycle_day ?? Number(dailyStage[1])
      : reading.stage === '6 Meses'
        ? 1
        : reading.stage === '1 Ano'
          ? 2
          : null;
    if (step === null || !Number.isInteger(step) || step < 1) {
      throw new Error(`Etapa inválida na leitura ${reading.id}: ${reading.stage}.`);
    }

    let cycleId = reading.cycle_id;
    if (scheduleType === 'daily' && cycleId !== null) {
      const currentCycle = db.prepare(`
        SELECT schedule_type FROM reading_cycles WHERE id = ?
      `).get(cycleId) as { schedule_type: ScheduleType } | undefined;
      if (!currentCycle || currentCycle.schedule_type !== 'daily') cycleId = null;
    } else if (scheduleType === 'semiannual') {
      cycleId = null;
    }

    const fallbackStart = scheduleType === 'semiannual'
      ? addMonths(reading.reading_date, -scheduleSettings.semiannual.interval_value * step)
      : reading.reading_date;
    if (cycleId === null) {
      cycleId = getOrCreateCycle(
        reading.inverter_id,
        scheduleType,
        reading.activation_date ?? fallbackStart
      );
    }

    const duplicateKey = `${cycleId}:${step}`;
    if (duplicateSteps.has(duplicateKey)) {
      const settings = scheduleSettings[scheduleType];
      const cycleNumber = (nextCycleNumber.get(reading.inverter_id) as { next_cycle_number: number }).next_cycle_number;
      const result = createCycle.run(
        reading.inverter_id,
        cycleNumber,
        'followup',
        reading.activation_date ?? fallbackStart,
        'completed',
        null,
        scheduleType,
        settings.interval_value,
        settings.interval_unit,
        settings.reading_count,
        'completed'
      );
      cycleId = Number(result.lastInsertRowid);
    } else {
      duplicateSteps.add(duplicateKey);
    }

    return { ...reading, cycle_id: cycleId, cycle_step: step };
  });

  db.exec(`
    CREATE TABLE readings_v5 (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inverter_id INTEGER NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
      reading_date TEXT NOT NULL,
      expected_kwh REAL NOT NULL CHECK (expected_kwh > 0),
      actual_kwh REAL NOT NULL CHECK (actual_kwh >= 0),
      observations TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      cycle_id INTEGER NOT NULL REFERENCES reading_cycles(id) ON DELETE CASCADE,
      cycle_step INTEGER NOT NULL CHECK (cycle_step > 0)
    );
  `);
  const insertReading = db.prepare(`
    INSERT INTO readings_v5 (
      id, inverter_id, reading_date, expected_kwh, actual_kwh, observations,
      created_at, cycle_id, cycle_step
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertAllReadings = db.transaction(() => {
    for (const reading of migratedReadings) {
      insertReading.run(
        reading.id,
        reading.inverter_id,
        reading.reading_date,
        reading.expected_kwh,
        reading.actual_kwh,
        reading.observations,
        reading.created_at,
        reading.cycle_id,
        reading.cycle_step
      );
    }
  });
  insertAllReadings();

  db.exec(`
    DROP TABLE readings;
    ALTER TABLE readings_v5 RENAME TO readings;
    CREATE UNIQUE INDEX unique_reading_cycle_step
      ON readings (cycle_id, cycle_step);

    UPDATE reading_cycles
    SET status = 'completed', completed_at = COALESCE(completed_at, date('now'))
    WHERE (
      SELECT COUNT(DISTINCT r.cycle_step)
      FROM readings r
      WHERE r.cycle_id = reading_cycles.id
    ) >= reading_count;
  `);
}
