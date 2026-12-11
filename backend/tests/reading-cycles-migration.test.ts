import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { migrateReadingCyclesV4 } from '../src/infra/migrations/reading-cycles-v4';

function createDatabase(): Database.Database {
  const db = new Database(':memory:');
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

test('migrates daily readings into initial cycle without losing readings', () => {
  const db = createDatabase();
  try {
    db.exec(`
      INSERT INTO readings (id, inverter_id, reading_date, stage, expected_kwh, actual_kwh, observations)
      VALUES
        (1, 1, '2026-12-02', 'Dia 1', 28.5, 29.1, 'Primeira leitura'),
        (2, 1, '2026-12-03', 'Dia 2', 28.5, 26.8, ''),
        (3, 1, '2026-12-07', '6 Meses', 5130, 4488, 'Marco preservado');
    `);

    db.transaction(() => migrateReadingCyclesV4(db))();

    const cycle = db.prepare('SELECT * FROM reading_cycles WHERE inverter_id = 1').get();
    assert.equal(cycle.cycle_number, 1);
    assert.equal(cycle.cycle_type, 'initial');

    const daily = db.prepare(`
      SELECT reading_date, stage, cycle_day, expected_kwh, actual_kwh, observations
      FROM readings WHERE stage LIKE 'Dia %' ORDER BY cycle_day
    `).all();
    assert.deepEqual(daily, [
      { reading_date: '2026-12-02', stage: 'Dia 1', cycle_day: 1, expected_kwh: 28.5, actual_kwh: 29.1, observations: 'Primeira leitura' },
      { reading_date: '2026-12-03', stage: 'Dia 2', cycle_day: 2, expected_kwh: 28.5, actual_kwh: 26.8, observations: '' }
    ]);

    const milestone = db.prepare(`SELECT cycle_id, cycle_day FROM readings WHERE stage = '6 Meses'`).get();
    assert.equal(milestone.cycle_id, null);
    assert.equal(milestone.cycle_day, null);
  } finally {
    db.close();
  }
});
