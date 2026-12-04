import Database from 'better-sqlite3';
import path from 'path';

const dbPath = path.resolve(__dirname, '..', '..', 'solar_monitoring.db');
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS clients (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      sale_date TEXT,
      capacity_kwp REAL NOT NULL CHECK(capacity_kwp > 0),
      activation_date TEXT NOT NULL,
      inverter_model TEXT DEFAULT '',
      notes TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS readings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      client_id INTEGER NOT NULL,
      reading_date TEXT NOT NULL,
      stage TEXT NOT NULL CHECK(stage IN (
        'Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7',
        '6 Meses', '1 Ano'
      )),
      expected_kwh REAL NOT NULL CHECK(expected_kwh > 0),
      actual_kwh REAL NOT NULL CHECK(actual_kwh >= 0),
      observations TEXT DEFAULT '',
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE CASCADE
    );

    CREATE INDEX IF NOT EXISTS idx_readings_client ON readings(client_id);
    CREATE INDEX IF NOT EXISTS idx_readings_stage ON readings(stage);
  `);

  const clientColumns = db.prepare('PRAGMA table_info(clients)').all() as Array<{ name: string }>;
  if (!clientColumns.some((column) => column.name === 'sale_date')) {
    db.exec('ALTER TABLE clients ADD COLUMN sale_date TEXT');
  }

  const countClients = db.prepare('SELECT COUNT(*) as total FROM clients').get() as { total: number };
  if (countClients.total === 0) {
    const insertClient = db.prepare(`
      INSERT INTO clients (name, sale_date, capacity_kwp, activation_date, inverter_model, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const joaoId = insertClient.run('João Silva', '2026-11-10', 6.6, '2026-11-25', 'Growatt 5500TL-S', 'Residencial — monitoramento Wi-Fi ativo').lastInsertRowid;
    const mariaId = insertClient.run('Maria Souza', '2026-05-15', 10.5, '2026-06-01', 'SOFAR 10KTLX', 'Comercial — revisão semestral').lastInsertRowid;
    const carlosId = insertClient.run('Carlos Oliveira', '2025-11-20', 8.2, '2025-12-02', 'Growatt 8000', 'Atenção à queda de eficiência no ciclo anual').lastInsertRowid;
    const anaId = insertClient.run('Ana Costa', '2026-11-29', 5.5, '2026-12-03', 'SOFAR 5KTLX', 'Ativação recente').lastInsertRowid;

    const insertReading = db.prepare(`
      INSERT INTO readings (client_id, reading_date, stage, expected_kwh, actual_kwh, observations)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    const seedReadings = [
      [joaoId, '2026-11-25', 'Dia 1', 26.4, 25.8, 'Sistema ativado, telemetria normal'],
      [joaoId, '2026-11-26', 'Dia 2', 26.4, 26.1, 'Geração dentro da curva esperada'],
      [joaoId, '2026-11-27', 'Dia 3', 26.4, 14.5, 'Dia nublado com chuva na região'],
      [joaoId, '2026-11-28', 'Dia 4', 26.4, 25.9, 'Geração estabilizada'],
      [joaoId, '2026-11-29', 'Dia 5', 26.4, 26.5, 'Ótima irradiação solar'],
      [joaoId, '2026-11-30', 'Dia 6', 26.4, 25.2, 'Sem falhas registradas'],
      [joaoId, '2026-12-01', 'Dia 7', 26.4, 26.0, 'Ciclo inicial de 7 dias concluído'],
      [mariaId, '2026-12-01', '6 Meses', 7560.0, 7720.0, 'Acumulado de 6 meses OK; sugerida limpeza'],
      [carlosId, '2026-12-02', '1 Ano', 11800.0, 9100.0, 'Queda de geração — agendar visita técnica e limpeza'],
      [anaId, '2026-12-03', 'Dia 1', 22.0, 17.5, 'Verificar possível sombreamento vespertino']
    ];

    const transaction = db.transaction(() => {
      for (const reading of seedReadings) {
        insertReading.run(...reading);
      }
    });
    transaction();
  }
}
