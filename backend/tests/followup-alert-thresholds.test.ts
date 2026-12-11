import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('automatically opens followups only when the latest weekly cycle reaches aggregate thresholds', async () => {
  const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), 'solar-followup-thresholds-'));
  const previousDatabasePath = process.env.SOLAR_MONITORING_DB_PATH;
  process.env.SOLAR_MONITORING_DB_PATH = path.join(temporaryDirectory, 'test.db');

  let database: typeof import('../src/infra/database').db | undefined;
  try {
    const [{ db, initDatabase }, { ensureInitialReadingCycles }, { syncAllInverterFollowups }] =
      await Promise.all([
        import('../src/infra/database'),
        import('../src/infra/repositories/reading-cycles.repository'),
        import('../src/infra/repositories/followups.repository')
      ]);
    database = db;
    initDatabase();

    const clientId = Number(db.prepare(`
      INSERT INTO clients (name, document_type, document_number)
      VALUES ('Cliente de teste', 'CPF', '11111111111')
    `).run().lastInsertRowid);
    const plantId = Number(db.prepare(`
      INSERT INTO plants (client_id, name, sale_date, activation_date)
      VALUES (?, 'Planta de teste', '2019-12-01', '2020-01-01')
    `).run(clientId).lastInsertRowid);
    const insertInverter = db.prepare(`
      INSERT INTO inverters (plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status)
      VALUES (?, 'Marca de teste', 'Modelo', ?, 5, 'active')
    `);
    const scenarios = [
      { serial: 'SN-FOLLOWUP-NORMAL', efficiencies: [0.49, 0.84, 1, 1, 1, 1, 1], shouldFollowUp: false },
      { serial: 'SN-FOLLOWUP-ATTENTION', efficiencies: [0.84, 0.84, 0.84, 1, 1, 1, 1], shouldFollowUp: true },
      { serial: 'SN-FOLLOWUP-CRITICAL', efficiencies: [0.49, 0.49, 0.49, 1, 1, 1, 1], shouldFollowUp: true }
    ];

    for (const scenario of scenarios) {
      const inverterId = Number(insertInverter.run(plantId, scenario.serial).lastInsertRowid);
      const cycles = ensureInitialReadingCycles(inverterId, '2020-01-01');
      const insertReading = db.prepare(`
        INSERT INTO readings (
          inverter_id, reading_date, expected_kwh, actual_kwh, observations, cycle_id, cycle_step
        ) VALUES (?, ?, 100, ?, '', ?, ?)
      `);

      scenario.efficiencies.forEach((efficiency, index) => {
        insertReading.run(
          inverterId,
          `2020-01-${String(index + 2).padStart(2, '0')}`,
          100 * efficiency,
          cycles.daily.id,
          index + 1
        );
      });
    }

    syncAllInverterFollowups();

    const followups = db.prepare(`
      SELECT i.serial_number, COUNT(f.id) AS count
      FROM inverters i
      LEFT JOIN inverter_followups f ON f.inverter_id = i.id
      WHERE i.serial_number LIKE 'SN-FOLLOWUP-%'
      GROUP BY i.id
    `).all() as Array<{ serial_number: string; count: number }>;
    const followupCounts = new Map(followups.map(({ serial_number, count }) => [serial_number, count]));
    for (const scenario of scenarios) {
      assert.equal(
        followupCounts.get(scenario.serial),
        scenario.shouldFollowUp ? 1 : 0,
        `${scenario.serial} follow-up count`
      );
    }
  } finally {
    if (database && database.open) database.close();
    if (previousDatabasePath === undefined) delete process.env.SOLAR_MONITORING_DB_PATH;
    else process.env.SOLAR_MONITORING_DB_PATH = previousDatabasePath;
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
