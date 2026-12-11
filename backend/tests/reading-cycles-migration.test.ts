import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { migrateReadingCyclesV4 } from '../src/infra/migrations/reading-cycles-v4';
import { migrateReadingCyclesV5 } from '../src/infra/migrations/reading-cycles-v5';

function createDatabase(): Database.Database {
  const db = new Database(':memory:');
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE inverter_followups (
      id INTEGER PRIMARY KEY
    );
    CREATE TABLE inverters (
      id INTEGER PRIMARY KEY,
      plant_id INTEGER NOT NULL,
      status TEXT NOT NULL
    );
    CREATE TABLE plants (
      id INTEGER PRIMARY KEY,
      activation_date TEXT
    );
    CREATE TABLE readings (
      id INTEGER PRIMARY KEY,
      inverter_id INTEGER NOT NULL,
      reading_date TEXT NOT NULL,
      stage TEXT NOT NULL,
      expected_kwh REAL NOT NULL,
      actual_kwh REAL NOT NULL,
      observations TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE (inverter_id, stage)
    );
    INSERT INTO plants VALUES (1, '2026-12-01');
    INSERT INTO inverters VALUES (1, 1, 'active');
  `);
  return db;
}

test('migrates daily and milestone readings into configured cycles without losing history', () => {
  const db = createDatabase();
  try {
    db.exec(`
      INSERT INTO readings (id, inverter_id, reading_date, stage, expected_kwh, actual_kwh, observations)
      VALUES
        (1, 1, '2026-12-02', 'Dia 1', 28.5, 29.1, 'Primeira leitura'),
        (2, 1, '2026-12-03', 'Dia 2', 28.5, 26.8, ''),
        (3, 1, '2026-12-07', '6 Meses', 5130, 4488, 'Marco preservado'),
        (4, 1, '2027-06-01', '1 Ano', 10260, 9301, 'Marco anual preservado');
    `);

    db.transaction(() => {
      migrateReadingCyclesV4(db);
      migrateReadingCyclesV5(db);
    })();

    const cycles = db.prepare(`
      SELECT schedule_type, interval_value, interval_unit, reading_count, status
      FROM reading_cycles WHERE inverter_id = 1 ORDER BY schedule_type
    `).all();
    assert.deepEqual(cycles, [
      {
        schedule_type: 'daily',
        interval_value: 1,
        interval_unit: 'day',
        reading_count: 7,
        status: 'open'
      },
      {
        schedule_type: 'semiannual',
        interval_value: 6,
        interval_unit: 'month',
        reading_count: 2,
        status: 'completed'
      }
    ]);

    const daily = db.prepare(`
      SELECT r.reading_date, r.cycle_step, r.expected_kwh, r.actual_kwh,
        r.observations, rc.schedule_type
      FROM readings r JOIN reading_cycles rc ON rc.id = r.cycle_id
      WHERE rc.schedule_type = 'daily' ORDER BY r.cycle_step
    `).all();
    assert.deepEqual(daily, [
      { reading_date: '2026-12-02', cycle_step: 1, expected_kwh: 28.5, actual_kwh: 29.1, observations: 'Primeira leitura', schedule_type: 'daily' },
      { reading_date: '2026-12-03', cycle_step: 2, expected_kwh: 28.5, actual_kwh: 26.8, observations: '', schedule_type: 'daily' }
    ]);

    const milestones = db.prepare(`
      SELECT r.reading_date, r.cycle_step, r.expected_kwh, r.actual_kwh,
        r.observations, rc.schedule_type, rc.interval_value, rc.interval_unit
      FROM readings r JOIN reading_cycles rc ON rc.id = r.cycle_id
      WHERE rc.schedule_type = 'semiannual' ORDER BY r.cycle_step
    `).all();
    assert.deepEqual(milestones, [
      { reading_date: '2026-12-07', cycle_step: 1, expected_kwh: 5130, actual_kwh: 4488, observations: 'Marco preservado', schedule_type: 'semiannual', interval_value: 6, interval_unit: 'month' },
      { reading_date: '2027-06-01', cycle_step: 2, expected_kwh: 10260, actual_kwh: 9301, observations: 'Marco anual preservado', schedule_type: 'semiannual', interval_value: 6, interval_unit: 'month' }
    ]);
    assert.equal(
      (db.prepare('PRAGMA table_info(readings)').all() as Array<{ name: string }>).some((column) => column.name === 'stage'),
      false
    );
  } finally {
    db.close();
  }
});

test('creates an independent semiannual cycle for active inverters with no milestone history', () => {
  const db = createDatabase();
  try {
    db.transaction(() => {
      migrateReadingCyclesV4(db);
      migrateReadingCyclesV5(db);
    })();

    const cycles = db.prepare(`
      SELECT schedule_type, status, interval_value, interval_unit, reading_count
      FROM reading_cycles WHERE inverter_id = 1 ORDER BY cycle_number
    `).all();
    assert.deepEqual(cycles, [
      { schedule_type: 'daily', status: 'open', interval_value: 1, interval_unit: 'day', reading_count: 7 },
      { schedule_type: 'semiannual', status: 'open', interval_value: 6, interval_unit: 'month', reading_count: 2 }
    ]);
  } finally {
    db.close();
  }
});
