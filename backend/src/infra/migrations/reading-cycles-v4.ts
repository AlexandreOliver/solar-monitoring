import Database from 'better-sqlite3';

export function migrateReadingCyclesV4(db: Database.Database): void {
  db.exec(`
    CREATE TABLE reading_cycles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inverter_id INTEGER NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
      cycle_number INTEGER NOT NULL CHECK (cycle_number >= 1),
      cycle_type TEXT NOT NULL CHECK (cycle_type IN ('initial', 'followup')),
      started_at TEXT NOT NULL,
      completed_at TEXT,
      status TEXT NOT NULL CHECK (status IN ('open', 'completed')),
      source_followup_id INTEGER REFERENCES inverter_followups(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (inverter_id, cycle_number)
    );

    CREATE INDEX idx_reading_cycles_inverter_status
      ON reading_cycles (inverter_id, status);

    CREATE UNIQUE INDEX unique_open_cycle_per_inverter
      ON reading_cycles (inverter_id)
      WHERE status = 'open';

    ALTER TABLE readings RENAME TO readings_before_cycles_v4;

    CREATE TABLE readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inverter_id INTEGER NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
      reading_date TEXT NOT NULL,
      stage TEXT NOT NULL CHECK (stage IN ('Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7', '6 Meses', '1 Ano')),
      expected_kwh REAL NOT NULL CHECK (expected_kwh > 0),
      actual_kwh REAL NOT NULL CHECK (actual_kwh >= 0),
      observations TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      cycle_id INTEGER REFERENCES reading_cycles(id) ON DELETE CASCADE,
      cycle_day INTEGER CHECK (cycle_day BETWEEN 1 AND 7)
    );

    INSERT INTO readings (
      id, inverter_id, reading_date, stage, expected_kwh,
      actual_kwh, observations, created_at
    )
    SELECT
      id, inverter_id, reading_date, stage, expected_kwh,
      actual_kwh, observations, created_at
    FROM readings_before_cycles_v4;

    DROP TABLE readings_before_cycles_v4;

    CREATE UNIQUE INDEX unique_reading_cycle_day
      ON readings (cycle_id, cycle_day)
      WHERE cycle_id IS NOT NULL AND cycle_day IS NOT NULL;
  `);

  const activeInverters = db.prepare(`
    SELECT i.id AS inverter_id, p.activation_date
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    WHERE i.status = 'active' AND p.activation_date IS NOT NULL
  `).all() as Array<{ inverter_id: number; activation_date: string }>;

  const insertCycle = db.prepare(`
    INSERT INTO reading_cycles (
      inverter_id, cycle_number, cycle_type, started_at, status
    ) VALUES (?, 1, 'initial', ?, 'open')
  `);
  const findCycle = db.prepare(`
    SELECT id FROM reading_cycles
    WHERE inverter_id = ? AND cycle_number = 1
  `);
  const updateReading = db.prepare(`
    UPDATE readings
    SET cycle_id = ?, cycle_day = ?
    WHERE id = ?
  `);

  for (const inverter of activeInverters) {
    insertCycle.run(inverter.inverter_id, inverter.activation_date);
    const cycle = findCycle.get(inverter.inverter_id) as { id: number };

    let completedDays = 0;
    for (let day = 1; day <= 7; day += 1) {
      const reading = db.prepare(`
        SELECT id FROM readings
        WHERE inverter_id = ? AND stage = ?
        LIMIT 1
      `).get(inverter.inverter_id, `Dia ${day}`) as { id: number } | undefined;
      if (reading) {
        updateReading.run(cycle.id, day, reading.id);
        completedDays += 1;
      }
    }

    if (completedDays === 7) {
      db.prepare(`
        UPDATE reading_cycles
        SET status = 'completed', completed_at = date('now')
        WHERE id = ?
      `).run(cycle.id);
    }
  }
}
