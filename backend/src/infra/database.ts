import Database from 'better-sqlite3';
import path from 'path';
import { migrateReadingScheduleV2 } from './migrations/reading-schedule-v2';

const dbPath = process.env.SOLAR_MONITORING_DB_PATH || path.join(__dirname, '../../solar_monitoring.db');
export const db = new Database(dbPath);
db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

const schema = `
  CREATE TABLE clients (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    document_type TEXT NOT NULL CHECK (document_type IN ('CPF', 'CNPJ')),
    document_number TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (document_type, document_number)
  );

  CREATE TABLE plants (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    client_id INTEGER NOT NULL REFERENCES clients(id) ON DELETE CASCADE,
    name TEXT NOT NULL,
    sale_date TEXT NOT NULL,
    activation_date TEXT,
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (client_id, name)
  );

  CREATE TABLE inverters (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    plant_id INTEGER NOT NULL REFERENCES plants(id) ON DELETE CASCADE,
    manufacturer TEXT NOT NULL,
    model TEXT NOT NULL,
    serial_number TEXT,
    dc_capacity_kwp REAL NOT NULL CHECK (dc_capacity_kwp > 0),
    status TEXT NOT NULL DEFAULT 'planned'
      CHECK (status IN ('planned', 'installed', 'active', 'decommissioned')),
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    CHECK (status NOT IN ('installed', 'active', 'decommissioned')
      OR (length(trim(manufacturer)) > 0 AND length(trim(model)) > 0 AND length(trim(serial_number)) > 0))
  );

  CREATE UNIQUE INDEX unique_inverter_manufacturer_serial
    ON inverters (manufacturer COLLATE NOCASE, serial_number COLLATE NOCASE)
    WHERE serial_number IS NOT NULL AND length(trim(serial_number)) > 0;

  CREATE TABLE readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    inverter_id INTEGER NOT NULL REFERENCES inverters(id) ON DELETE CASCADE,
    reading_date TEXT NOT NULL,
    stage TEXT NOT NULL CHECK (stage IN ('Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7', '6 Meses', '1 Ano')),
    expected_kwh REAL NOT NULL CHECK (expected_kwh > 0),
    actual_kwh REAL NOT NULL CHECK (actual_kwh >= 0),
    observations TEXT NOT NULL DEFAULT '',
    created_at TEXT NOT NULL DEFAULT (datetime('now')),
    UNIQUE (inverter_id, stage)
  );
`;

const seed = db.transaction(() => {
  const insertClient = db.prepare(`
    INSERT INTO clients (name, document_type, document_number) VALUES (?, ?, ?)
  `);
  const clientA = Number(insertClient.run('Cliente Exemplo Residencial', 'CPF', '52998224725').lastInsertRowid);
  const clientB = Number(insertClient.run('Cliente Exemplo Comercial', 'CNPJ', '11222333000181').lastInsertRowid);

  const insertPlant = db.prepare(`
    INSERT INTO plants (client_id, name, sale_date, activation_date) VALUES (?, ?, ?, ?)
  `);
  const plantA = Number(insertPlant.run(clientA, 'Residência', '2025-01-10', '2025-01-20').lastInsertRowid);
  insertPlant.run(clientA, 'Oficina', '2025-02-05', null);
  const plantB = Number(insertPlant.run(clientB, 'Açaíteria', '2025-02-01', null).lastInsertRowid);

  const insertInverter = db.prepare(`
    INSERT INTO inverters (
      plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const inverterA = Number(
    insertInverter.run(plantA, 'Growatt', 'MIN 5000TL-X', 'DEMO-GW-001', 7.5, 'active').lastInsertRowid
  );
  insertInverter.run(plantA, 'Solis', 'S6-GR1P3K', 'DEMO-SL-002', 3, 'active');
  insertInverter.run(plantB, 'Solis', 'S6-GR1P5K', null, 5, 'planned');

  const insertReading = db.prepare(`
    INSERT INTO readings (
      inverter_id, reading_date, stage, expected_kwh, actual_kwh, observations
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  insertReading.run(inverterA, '2025-01-21', 'Dia 1', 28.5, 29.1, '');
});

export function initDatabase(): void {
  const version = Number(db.pragma('user_version', { simple: true }));
  if (version === 2) return;
  if (version > 2) {
    throw new Error(`Versão de banco ${version} não suportada por esta versão da aplicação.`);
  }
  if (version === 1) {
    const migrate = db.transaction(() => {
      migrateReadingScheduleV2(db);
      db.pragma('user_version = 2');
    });
    migrate();
    return;
  }

  const tables = db
    .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")
    .all() as Array<{ name: string }>;
  const existingNames = new Set(tables.map((table) => table.name));
  const isLegacySchema = existingNames.has('clients') && existingNames.has('readings');
  if (tables.length && !isLegacySchema) {
    throw new Error('Banco de dados sem versão reconhecida; a inicialização foi interrompida para preservar os dados.');
  }
  if (isLegacySchema) {
    const clientColumns = new Set(
      (db.prepare('PRAGMA table_info(clients)').all() as Array<{ name: string }>).map((column) => column.name)
    );
    const readingColumns = new Set(
      (db.prepare('PRAGMA table_info(readings)').all() as Array<{ name: string }>).map((column) => column.name)
    );
    const knownLegacySchema =
      tables.length === 2 &&
      ['name', 'sale_date', 'capacity_kwp', 'activation_date', 'inverter_model', 'notes'].every((name) =>
        clientColumns.has(name)
      ) &&
      ['client_id', 'reading_date', 'stage', 'expected_kwh', 'actual_kwh', 'observations'].every((name) =>
        readingColumns.has(name)
      );
    if (!knownLegacySchema) {
      throw new Error('Schema legado não reconhecido; a inicialização foi interrompida para preservar os dados.');
    }
    if (process.env.SOLAR_MONITORING_RESET_LEGACY_DEMO !== 'true') {
      throw new Error(
        'Base legada detectada. Faça backup e defina SOLAR_MONITORING_RESET_LEGACY_DEMO=true apenas se os registros forem dados de demonstração descartáveis.'
      );
    }
  }

  const initialize = db.transaction(() => {
    if (isLegacySchema) {
      db.exec('DROP TABLE readings; DROP TABLE clients;');
      console.warn('Banco legado de demonstração recriado para o modelo cliente/planta/inversor.');
    }
    db.exec(schema);
    seed();
    db.pragma('user_version = 2');
  });
  initialize();
}
