import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { Request, Response } from 'express';

test('creates daily and semiannual readings in independent cycles through the API controller', async () => {
  const temporaryDirectory = mkdtempSync(path.join(os.tmpdir(), 'solar-reading-cycles-'));
  const previousDatabasePath = process.env.SOLAR_MONITORING_DB_PATH;
  process.env.SOLAR_MONITORING_DB_PATH = path.join(temporaryDirectory, 'test.db');

  let database: typeof import('../src/infra/database').db | undefined;
  try {
    const [{ db, initDatabase }, { ensureInitialReadingCycles, findReadingCycles }, { createReading, editReading }] =
      await Promise.all([
        import('../src/infra/database'),
        import('../src/infra/repositories/reading-cycles.repository'),
        import('../src/controllers/readings.controller')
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
    const inverterId = Number(db.prepare(`
      INSERT INTO inverters (plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status)
      VALUES (?, 'Marca de teste', 'Modelo', 'SN-CYCLE-1', 2, 'active')
    `).run(plantId).lastInsertRowid);
    const editInverterId = Number(db.prepare(`
      INSERT INTO inverters (plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status)
      VALUES (?, 'Marca de teste', 'Modelo', 'SN-CYCLE-2', 2, 'active')
    `).run(plantId).lastInsertRowid);
    const firstCycles = ensureInitialReadingCycles(inverterId, '2020-01-01');
    const editCycles = ensureInitialReadingCycles(editInverterId, '2020-01-01');

    function invoke(
      controller: typeof createReading | typeof editReading,
      body: Record<string, unknown>,
      params: Record<string, string> = {}
    ) {
      const response = {
        statusCode: 200,
        body: undefined as unknown,
        status(code: number) {
          this.statusCode = code;
          return this;
        },
        json(value: unknown) {
          this.body = value;
          return this;
        }
      };
      controller({ body, params } as Request, response as Response);
      return response;
    }

    const firstSemiannual = invoke(createReading, {
      inverter_id: inverterId,
      stage: '6 Meses',
      reading_date: '2020-07-01',
      actual_kwh: 1300
    });
    assert.equal(firstSemiannual.statusCode, 201);
    assert.equal((firstSemiannual.body as { expected_kwh: number }).expected_kwh, 1368);
    assert.equal((firstSemiannual.body as { cycle_id: number }).cycle_id, firstCycles.semiannual.id);

    const duplicate = invoke(createReading, {
      inverter_id: inverterId,
      stage: '6 Meses',
      reading_date: '2020-07-02',
      actual_kwh: 1300
    });
    assert.equal(duplicate.statusCode, 409);

    const secondSemiannual = invoke(createReading, {
      inverter_id: inverterId,
      stage: '1 Ano',
      reading_date: '2021-01-01',
      actual_kwh: 1300
    });
    assert.equal(secondSemiannual.statusCode, 201);
    assert.equal((secondSemiannual.body as { expected_kwh: number }).expected_kwh, 1368);
    assert.equal(
      findReadingCycles(inverterId, 'completed', 'semiannual').length,
      1
    );

    const daily = invoke(createReading, {
      inverter_id: inverterId,
      reading_date: '2020-01-02',
      actual_kwh: 7
    });
    assert.equal(daily.statusCode, 201);
    assert.equal((daily.body as { cycle_id: number }).cycle_id, firstCycles.daily.id);
    assert.equal(findReadingCycles(inverterId, 'open', 'daily').length, 1);

    const semiannualToEdit = invoke(createReading, {
      inverter_id: editInverterId,
      stage: '6 Meses',
      reading_date: '2020-07-01',
      actual_kwh: 1300
    });
    const readingId = (semiannualToEdit.body as { id: number }).id;
    const edited = invoke(
      editReading,
      {
        stage: '1 Ano',
        reading_date: '2021-01-01',
        actual_kwh: 1200
      },
      { id: String(readingId) }
    );
    assert.equal(edited.statusCode, 200);
    assert.equal((edited.body as { cycle_step: number }).cycle_step, 2);
    assert.equal((edited.body as { expected_kwh: number }).expected_kwh, 1368);
    assert.equal((edited.body as { cycle_id: number }).cycle_id, editCycles.semiannual.id);
  } finally {
    if (database && database.open) database.close();
    if (previousDatabasePath === undefined) delete process.env.SOLAR_MONITORING_DB_PATH;
    else process.env.SOLAR_MONITORING_DB_PATH = previousDatabasePath;
    rmSync(temporaryDirectory, { recursive: true, force: true });
  }
});
