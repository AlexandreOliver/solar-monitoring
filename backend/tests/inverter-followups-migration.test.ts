import assert from 'node:assert/strict';
import test from 'node:test';
import Database from 'better-sqlite3';
import { migrateInverterFollowupsV3 } from '../src/infra/migrations/inverter-followups-v3';

test('adds followup tables and preserves existing inverter tables', () => {
  const db = new Database(':memory:');
  try {
    db.exec(`
      CREATE TABLE inverters (
        id INTEGER PRIMARY KEY,
        manufacturer TEXT NOT NULL,
        model TEXT NOT NULL
      );
      INSERT INTO inverters VALUES (1, 'Growatt', 'MIN 5000TL-X');
    `);

    db.transaction(() => migrateInverterFollowupsV3(db))();

    assert.equal(db.prepare('SELECT COUNT(*) AS c FROM inverters').get().c, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type='table' AND name='inverter_followups'").get().c, 1);
    assert.equal(db.prepare("SELECT COUNT(*) AS c FROM sqlite_master WHERE type='table' AND name='followup_actions'").get().c, 1);
  } finally {
    db.close();
  }
});
