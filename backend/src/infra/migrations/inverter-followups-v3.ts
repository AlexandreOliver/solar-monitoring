import Database from 'better-sqlite3';

export function migrateInverterFollowupsV3(db: Database.Database): void {
  db.exec(`
    CREATE TABLE inverter_followups (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      inverter_id INTEGER NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
      status TEXT NOT NULL CHECK (status IN ('open', 'monitoring', 'resolved')),
      opened_at TEXT NOT NULL DEFAULT (datetime('now')),
      resolved_at TEXT,
      final_observation TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE UNIQUE INDEX unique_active_followup_per_inverter
      ON inverter_followups (inverter_id)
      WHERE status IN ('open', 'monitoring');

    CREATE TABLE followup_actions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      followup_id INTEGER NOT NULL REFERENCES inverter_followups(id) ON DELETE CASCADE,
      action_date TEXT NOT NULL,
      action_type TEXT NOT NULL CHECK (action_type IN (
        'cleaning', 'inspection', 'diagnosis', 'customer_contact',
        'configuration', 'repair', 'other'
      )),
      description TEXT NOT NULL,
      result TEXT NOT NULL CHECK (result IN ('resolved', 'monitoring', 'not_resolved')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX idx_followup_actions_followup_date
      ON followup_actions (followup_id, action_date DESC);
  `);
}
