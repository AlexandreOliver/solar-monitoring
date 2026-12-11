import Database from 'better-sqlite3';
import dotenv from 'dotenv';
import path from 'path';
import { migrateReadingScheduleV2 } from './migrations/reading-schedule-v2';
import { migrateInverterFollowupsV3 } from './migrations/inverter-followups-v3';
import { migrateReadingCyclesV4 } from './migrations/reading-cycles-v4';
import { migrateReadingCyclesV5 } from './migrations/reading-cycles-v5';

dotenv.config({ path: path.resolve(__dirname, '../../.env') });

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
`;

const addDays = (date: Date, days: number): string => {
  const result = new Date(date);
  result.setHours(12, 0, 0, 0);
  result.setDate(result.getDate() + days);
  const year = result.getFullYear();
  const month = String(result.getMonth() + 1).padStart(2, '0');
  const day = String(result.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
};

const addMonthsToIsoDate = (value: string, months: number): string => {
  const result = new Date(`${value}T00:00:00.000Z`);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result.toISOString().slice(0, 10);
};

const seed = db.transaction(() => {
  const today = new Date();
  const insertClient = db.prepare(`
    INSERT INTO clients (name, document_type, document_number) VALUES (?, ?, ?)
  `);
  const clientResidential = Number(insertClient.run('Cliente Exemplo Residencial', 'CPF', '52998224725').lastInsertRowid);
  const clientCommercial = Number(insertClient.run('Cliente Exemplo Comercial', 'CNPJ', '11222333000181').lastInsertRowid);
  const clientAgricultural = Number(insertClient.run('Fazenda Demonstrativa', 'CNPJ', '04252011000110').lastInsertRowid);

  const insertPlant = db.prepare(`
    INSERT INTO plants (client_id, name, sale_date, activation_date) VALUES (?, ?, ?, ?)
  `);
  const residenceActivationDate = addDays(today, -65);
  const residence = Number(insertPlant.run(
    clientResidential,
    'Residência Demonstrativa',
    addDays(today, -75),
    residenceActivationDate
  ).lastInsertRowid);
  const workshop = Number(insertPlant.run(clientResidential, 'Oficina Demonstrativa', addDays(today, -55), null).lastInsertRowid);
  const acaiShop = Number(insertPlant.run(clientCommercial, 'Açaíteria Demonstrativa', addDays(today, -60), addDays(today, -45)).lastInsertRowid);
  const warehouse = Number(insertPlant.run(clientCommercial, 'Depósito Demonstrativo', addDays(today, -40), null).lastInsertRowid);
  const farm = Number(insertPlant.run(clientAgricultural, 'Usina Rural Demonstrativa', addDays(today, -50), addDays(today, -35)).lastInsertRowid);

  const insertInverter = db.prepare(`
    INSERT INTO inverters (
      plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);
  const residenceGrowatt = Number(
    insertInverter.run(residence, 'Growatt', 'MIN 5000TL-X', 'DEMO-GW-001', 7.5, 'active').lastInsertRowid
  );
  const residenceSolis = Number(
    insertInverter.run(residence, 'Solis', 'S6-GR1P3K', 'DEMO-SL-002', 3, 'active').lastInsertRowid
  );
  insertInverter.run(workshop, 'Deye', 'SUN-10K-G05', 'DEMO-DY-003', 10, 'installed');
  insertInverter.run(workshop, 'Huawei', 'SUN2000-6KTL', null, 6, 'planned');
  const acaiGoodwe = Number(
    insertInverter.run(acaiShop, 'GoodWe', 'GW5000D-NS', 'DEMO-GW-004', 5.2, 'active').lastInsertRowid
  );
  insertInverter.run(acaiShop, 'Fronius', 'Primo 8.2-1', 'DEMO-FR-005', 8.2, 'decommissioned');
  insertInverter.run(warehouse, 'Sofar', 'HYD 5KTL-3PH', null, 5, 'planned');
  const farmSungrow = Number(
    insertInverter.run(farm, 'Sungrow', 'SG20RT', 'DEMO-SG-006', 24, 'active').lastInsertRowid
  );
  const farmGrowatt = Number(
    insertInverter.run(farm, 'Growatt', 'MAX 100KTL3-X LV', 'DEMO-GW-007', 30, 'active').lastInsertRowid
  );

  const insertReading = db.prepare(`
    INSERT INTO readings (
      inverter_id, reading_date, stage, expected_kwh, actual_kwh, observations
    ) VALUES (?, ?, ?, ?, ?, ?)
  `);

  const growattDaily = [29.1, 26.8, 24.2, 30.4, 22.1, 31.2, 27.5];
  growattDaily.forEach((actual, index) => {
    insertReading.run(
      residenceGrowatt,
      addDays(today, -64 + index),
      `Dia ${index + 1}`,
      28.5,
      actual,
      index === 3 ? 'Leitura posterior à limpeza dos módulos.' : ''
    );
  });

  insertReading.run(
    residenceGrowatt,
    addMonthsToIsoDate(residenceActivationDate, 6),
    '6 Meses',
    5130,
    4488,
    'Primeira leitura do ciclo semestral demonstrativo.'
  );
  insertReading.run(
    residenceGrowatt,
    addMonthsToIsoDate(residenceActivationDate, 12),
    '1 Ano',
    5130,
    4650,
    'Segunda leitura do ciclo semestral demonstrativo.'
  );

  insertReading.run(residenceSolis, addDays(today, -44), 'Dia 1', 11.4, 12.1, 'Geração dentro da faixa normal.');
  insertReading.run(residenceSolis, addDays(today, -43), 'Dia 2', 11.4, 8.7, 'Possível sombreamento matinal.');
  insertReading.run(residenceSolis, addDays(today, -42), 'Dia 3', 11.4, 6.2, 'Equipamento precisa de acompanhamento.');

  insertReading.run(acaiGoodwe, addDays(today, -44), 'Dia 1', 19.76, 18.9, 'Primeira leitura da usina comercial.');
  insertReading.run(acaiGoodwe, addDays(today, -43), 'Dia 2', 19.76, 17.1, 'Desempenho satisfatório.');
  insertReading.run(acaiGoodwe, addDays(today, -42), 'Dia 3', 19.76, 16.2, 'Céu parcialmente nublado.');

  insertReading.run(farmSungrow, addDays(today, -34), 'Dia 1', 91.2, 88.4, 'Usina rural em operação normal.');
  insertReading.run(farmSungrow, addDays(today, -33), 'Dia 2', 91.2, 76.5, 'Perda moderada observada.');
  insertReading.run(farmGrowatt, addDays(today, -34), 'Dia 1', 114, 119.4, 'Desempenho acima da estimativa.');

  const additionalClients = [
    { name: 'Marina de Souza Almeida', documentType: 'CPF', documentNumber: '16899535009', plant: 'Casa de Praia', inverter: ['Deye', 'SUN-8K-G05', 'DEMO-MS-101', 8], state: 'awaiting_inspection' },
    { name: 'Carlos Eduardo Pereira', documentType: 'CPF', documentNumber: '11144477735', plant: 'Apartamento', inverter: ['GoodWe', 'GW4000D-NS', 'DEMO-CP-102', 4.8], state: 'awaiting_inspection' },
    { name: 'Ana Luiza Rodrigues', documentType: 'CPF', documentNumber: '39053344705', plant: 'Chácara', inverter: ['Growatt', 'MIN 6000TL-X', 'DEMO-AR-103', 6.6], state: 'awaiting_inspection' },
    { name: 'Rafael Augusto Costa', documentType: 'CPF', documentNumber: '12345678909', plant: 'Residência Alphaville', inverter: ['Solis', 'S6-GR1P5K', 'DEMO-RC-104', 5.4], state: 'awaiting_inspection' },
    { name: 'Confeitaria Bela Vista', documentType: 'CNPJ', documentNumber: '19131243000197', plant: 'Loja Bela Vista', inverter: ['Sofar', 'HYD 5KTL-3PH', null, 5], state: 'awaiting_inverter' },
    { name: 'Academia Movimento & Vida', documentType: 'CNPJ', documentNumber: '18236120000158', plant: 'Unidade Centro', inverter: ['Huawei', 'SUN2000-10KTL', null, 11], state: 'awaiting_inverter' },
    { name: 'João Henrique Mendes', documentType: 'CPF', documentNumber: '30629058009', plant: 'Casa Nova', inverter: ['Growatt', 'MIN 3600TL-X', 'DEMO-JM-107', 4.2], state: 'future_schedule' },
    { name: 'Fernanda Batista Lima', documentType: 'CPF', documentNumber: '09653415018', plant: 'Consultório', inverter: ['Solis', 'S6-GR1P3K', 'DEMO-FL-108', 3.8], state: 'future_schedule' },
    { name: 'Mercado Central do Bairro', documentType: 'CNPJ', documentNumber: '60343604000160', plant: 'Mercado Central', inverter: ['Fronius', 'Symo 10.0-3-M', 'DEMO-MC-109', 12], state: 'future_schedule' },
    { name: 'Condomínio Solar Horizonte', documentType: 'CNPJ', documentNumber: '13937088000160', plant: 'Área Comum', inverter: ['Sungrow', 'SG15RT', 'DEMO-CS-110', 16], state: 'future_schedule' },
    { name: 'Beatriz Cristina Santos', documentType: 'CPF', documentNumber: '71492176032', plant: 'Pousada Serra', inverter: ['Deye', 'SUN-10K-G05', 'DEMO-BS-111', 10.5], state: 'future_schedule' },
    { name: 'Transportadora Martins', documentType: 'CNPJ', documentNumber: '72555643000194', plant: 'Galpão Logístico', inverter: ['Growatt', 'MAX 50KTL3-LV', 'DEMO-TM-112', 45], state: 'future_schedule' }
  ] as const;

  additionalClients.forEach((client, index) => {
    const clientId = Number(insertClient.run(
      client.name,
      client.documentType,
      client.documentNumber
    ).lastInsertRowid);

    const status = client.state === 'future_schedule'
      ? 'active'
      : client.state === 'awaiting_inspection'
        ? 'installed'
        : 'planned';
    const activationDate = client.state === 'future_schedule'
      ? addDays(today, 7)
      : null;

    const plantId = Number(insertPlant.run(
      clientId,
      client.plant,
      addDays(today, -25),
      activationDate
    ).lastInsertRowid);

    insertInverter.run(
      plantId,
      client.inverter[0],
      client.inverter[1],
      client.inverter[2],
      client.inverter[3],
      status
    );
  });
});

export function initDatabase(): void {
  const version = Number(db.pragma('user_version', { simple: true }));
  if (version === 5) return;
  if (version > 5) {
    throw new Error(`Versão de banco ${version} não suportada por esta versão da aplicação.`);
  }
  if (version === 4) {
    const migrate = db.transaction(() => {
      migrateReadingCyclesV5(db);
      db.pragma('user_version = 5');
    });
    migrate();
    return;
  }
  if (version === 3) {
    const migrate = db.transaction(() => {
      migrateReadingCyclesV4(db);
      db.pragma('user_version = 4');
      migrateReadingCyclesV5(db);
      db.pragma('user_version = 5');
    });
    migrate();
    return;
  }
  if (version === 2) {
    const migrate = db.transaction(() => {
      migrateInverterFollowupsV3(db);
      db.pragma('user_version = 3');
      migrateReadingCyclesV4(db);
      db.pragma('user_version = 4');
      migrateReadingCyclesV5(db);
      db.pragma('user_version = 5');
    });
    migrate();
    return;
  }
  if (version === 1) {
    const migrate = db.transaction(() => {
      migrateReadingScheduleV2(db);
      db.pragma('user_version = 2');
      migrateInverterFollowupsV3(db);
      db.pragma('user_version = 3');
      migrateReadingCyclesV4(db);
      db.pragma('user_version = 4');
      migrateReadingCyclesV5(db);
      db.pragma('user_version = 5');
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
    db.pragma('user_version = 3');
    migrateReadingCyclesV4(db);
    db.pragma('user_version = 4');
    migrateReadingCyclesV5(db);
    db.pragma('user_version = 5');
  });
  initialize();
}
