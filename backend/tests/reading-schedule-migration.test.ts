import assert from 'node:assert/strict';
import Database from 'better-sqlite3';
import test from 'node:test';
import { migrateReadingScheduleV2 } from '../src/infra/migrations/reading-schedule-v2';

function createDatabase(): Database.Database {
  const db = new Database(':memory:');
  db.exec(`
    CREATE TABLE plants (id INTEGER PRIMARY KEY, activation_date TEXT);
    CREATE TABLE inverters (id INTEGER PRIMARY KEY, plant_id INTEGER NOT NULL);
    CREATE TABLE readings (
      id INTEGER PRIMARY KEY,
      inverter_id INTEGER NOT NULL,
      reading_date TEXT NOT NULL,
      stage TEXT NOT NULL,
      actual_kwh REAL NOT NULL,
      observations TEXT NOT NULL,
      UNIQUE (inverter_id, stage)
    );
    INSERT INTO plants VALUES (1, '2025-01-20');
    INSERT INTO inverters VALUES (1, 1);
  `);
  return db;
}

test('removes only activation-day Day 1 and shifts later daily stages', () => {
  const db = createDatabase();
  try {
    db.exec(`
      INSERT INTO readings VALUES
        (1, 1, '2025-01-20', 'Dia 1', 10, 'vistoria'),
        (2, 1, '2025-01-21', 'Dia 2', 20, 'primeiro dia completo'),
        (3, 1, '2025-01-26', 'Dia 7', 30, 'última leitura'),
        (4, 1, '2025-07-20', '6 Meses', 40, 'marco preservado');
    `);

    db.transaction(() => migrateReadingScheduleV2(db))();

    const readings = db.prepare(`
      SELECT reading_date, stage, actual_kwh, observations
      FROM readings ORDER BY id
    `).all();
    assert.deepEqual(readings, [
      {
        reading_date: '2025-01-21',
        stage: 'Dia 1',
        actual_kwh: 20,
        observations: 'primeiro dia completo'
      },
      {
        reading_date: '2025-01-26',
        stage: 'Dia 6',
        actual_kwh: 30,
        observations: 'última leitura'
      },
      {
        reading_date: '2025-07-20',
        stage: '6 Meses',
        actual_kwh: 40,
        observations: 'marco preservado'
      }
    ]);
  } finally {
    db.close();
  }
});

test('rolls back when another stage has a reading on activation day', () => {
  const db = createDatabase();
  try {
    db.exec(`
      INSERT INTO readings VALUES
        (1, 1, '2025-01-20', 'Dia 1', 10, 'vistoria'),
        (2, 1, '2025-01-20', 'Dia 2', 20, 'inconsistente');
    `);

    assert.throws(
      () => db.transaction(() => migrateReadingScheduleV2(db))(),
      /há leitura diferente de Dia 1 na data de ativação/
    );
    assert.equal(
      db.prepare('SELECT COUNT(*) AS count FROM readings').get()?.count,
      2
    );
  } finally {
    db.close();
  }
});
