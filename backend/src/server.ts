import express, { Request, Response } from 'express';
import cors from 'cors';
import { db, initDatabase } from './database';

initDatabase();

const app = express();
const PORT = process.env.PORT || 4000;

app.use(cors());
app.use(express.json());

const VALID_STAGES = [
  'Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7',
  '6 Meses', '1 Ano'
] as const;

type Stage = (typeof VALID_STAGES)[number];

function computeStatus(efficiency: number): 'OK' | 'Atenção' | 'Alerta Crítico' {
  if (efficiency >= 0.85) return 'OK';
  if (efficiency >= 0.70) return 'Atenção';
  return 'Alerta Crítico';
}

function addMonthsIso(isoDate: string, monthsToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 + monthsToAdd, d));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function addDaysIso(isoDate: string, daysToAdd: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + daysToAdd));
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/clients', (_req: Request, res: Response) => {
  try {
    const clients = db.prepare(`
      SELECT id, name, capacity_kwp, activation_date, inverter_model, notes, created_at
      FROM clients
      ORDER BY name ASC
    `).all() as Array<{
      id: number;
      name: string;
      capacity_kwp: number;
      activation_date: string;
      inverter_model: string;
      notes: string;
      created_at: string;
    }>;

    const readings = db.prepare(`
      SELECT id, client_id, reading_date, stage, expected_kwh, actual_kwh
      FROM readings
    `).all() as Array<{
      id: number;
      client_id: number;
      reading_date: string;
      stage: Stage;
      expected_kwh: number;
      actual_kwh: number;
    }>;

    const todayIso = new Date().toISOString().slice(0, 10);

    const enriched = clients.map((client) => {
      const clientReadings = readings
        .filter((r) => r.client_id === client.id)
        .map((r) => {
          const efficiency = r.expected_kwh > 0 ? r.actual_kwh / r.expected_kwh : 0;
          return { ...r, efficiency, status: computeStatus(efficiency) };
        });

      const day1to7Readings = clientReadings.filter((r) => r.stage.startsWith('Dia '));
      const uniqueDaysCompleted = new Set(day1to7Readings.map((r) => r.stage)).size;

      const avgDays1to7 =
        day1to7Readings.length > 0
          ? day1to7Readings.reduce((acc, cur) => acc + cur.efficiency, 0) / day1to7Readings.length
          : null;

      const sixMonthReadings = clientReadings.filter((r) => r.stage === '6 Meses');
      const eff6Months =
        sixMonthReadings.length > 0
          ? sixMonthReadings.reduce((acc, cur) => acc + cur.efficiency, 0) / sixMonthReadings.length
          : null;

      const oneYearReadings = clientReadings.filter((r) => r.stage === '1 Ano');
      const eff1Year =
        oneYearReadings.length > 0
          ? oneYearReadings.reduce((acc, cur) => acc + cur.efficiency, 0) / oneYearReadings.length
          : null;

      const end7DaysDate = addDaysIso(client.activation_date, 6);
      const date6Months = addMonthsIso(client.activation_date, 6);
      const date1Year = addMonthsIso(client.activation_date, 12);

      const status6Months =
        eff6Months !== null
          ? 'Concluído'
          : todayIso >= date6Months
          ? 'Pendente Hoje'
          : 'Aguardando Prazo';

      const status1Year =
        eff1Year !== null
          ? 'Concluído'
          : todayIso >= date1Year
          ? 'Pendente Hoje'
          : 'Aguardando Prazo';

      const hasCritical = clientReadings.some((r) => r.status === 'Alerta Crítico');
      const hasWarning = clientReadings.some((r) => r.status === 'Atenção');

      const overallStatus = hasCritical
        ? 'Verificar Usina'
        : hasWarning
        ? 'Acompanhar'
        : clientReadings.length > 0
        ? 'Normal'
        : 'Sem Leituras';

      return {
        ...client,
        end_7_days_date: end7DaysDate,
        date_6_months: date6Months,
        date_1_year: date1Year,
        days_completed_count: uniqueDaysCompleted,
        avg_days_1_to_7: avgDays1to7,
        eff_6_months: eff6Months,
        eff_1_year: eff1Year,
        status_6_months: status6Months,
        status_1_year: status1Year,
        overall_status: overallStatus,
        total_readings: clientReadings.length
      };
    });

    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao buscar clientes.' });
  }
});

app.post('/api/clients', (req: Request, res: Response) => {
  try {
    const { name, capacity_kwp, activation_date, inverter_model = '', notes = '' } = req.body;
    if (!name || typeof name !== 'string' || !name.trim()) {
      return res.status(400).json({ error: 'Nome do cliente é obrigatório.' });
    }
    const cap = Number(capacity_kwp);
    if (!cap || cap <= 0) {
      return res.status(400).json({ error: 'Potência (kWp) deve ser maior que zero.' });
    }
    if (!activation_date || !/^\d{4}-\d{2}-\d{2}$/.test(activation_date)) {
      return res.status(400).json({ error: 'Data de ativação inválida (use YYYY-MM-DD).' });
    }

    const result = db.prepare(`
      INSERT INTO clients (name, capacity_kwp, activation_date, inverter_model, notes)
      VALUES (?, ?, ?, ?, ?)
    `).run(name.trim(), cap, activation_date, String(inverter_model).trim(), String(notes).trim());

    const created = db.prepare('SELECT * FROM clients WHERE id = ?').get(result.lastInsertRowid);
    res.status(201).json(created);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Erro ao criar cliente';
    if (message.includes('UNIQUE')) {
      return res.status(409).json({ error: 'Já existe um cliente cadastrado com esse nome.' });
    }
    res.status(500).json({ error: message });
  }
});

app.delete('/api/clients/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID inválido.' });
  const info = db.prepare('DELETE FROM clients WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Cliente não encontrado.' });
  res.json({ deleted: true });
});

app.get('/api/readings', (req: Request, res: Response) => {
  try {
    const { clientId, stage, status } = req.query;

    let sql = `
      SELECT
        r.id,
        r.client_id,
        c.name AS client_name,
        c.capacity_kwp,
        r.reading_date,
        r.stage,
        r.expected_kwh,
        r.actual_kwh,
        r.observations,
        r.created_at
      FROM readings r
      JOIN clients c ON c.id = r.client_id
      WHERE 1=1
    `;
    const params: Array<string | number> = [];

    if (clientId && clientId !== 'ALL') {
      sql += ' AND r.client_id = ?';
      params.push(Number(clientId));
    }
    if (stage && stage !== 'ALL') {
      sql += ' AND r.stage = ?';
      params.push(String(stage));
    }

    sql += ' ORDER BY r.reading_date DESC, r.id DESC';

    const rows = db.prepare(sql).all(...params) as Array<{
      id: number;
      client_id: number;
      client_name: string;
      capacity_kwp: number;
      reading_date: string;
      stage: Stage;
      expected_kwh: number;
      actual_kwh: number;
      observations: string;
      created_at: string;
    }>;

    const enriched = rows
      .map((row) => {
        const efficiency = row.expected_kwh > 0 ? row.actual_kwh / row.expected_kwh : 0;
        const rowStatus = computeStatus(efficiency);
        return {
          ...row,
          efficiency,
          status: rowStatus
        };
      })
      .filter((row) => {
        if (status && status !== 'ALL') {
          return row.status === status;
        }
        return true;
      });

    res.json(enriched);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao buscar leituras.' });
  }
});

app.post('/api/readings', (req: Request, res: Response) => {
  try {
    const { client_id, reading_date, stage, expected_kwh, actual_kwh, observations = '' } = req.body;

    const clientIdNum = Number(client_id);
    if (!clientIdNum) return res.status(400).json({ error: 'Selecione um cliente válido.' });

    const clientExists = db.prepare('SELECT id FROM clients WHERE id = ?').get(clientIdNum);
    if (!clientExists) return res.status(404).json({ error: 'Cliente não encontrado.' });

    if (!reading_date || !/^\d{4}-\d{2}-\d{2}$/.test(reading_date)) {
      return res.status(400).json({ error: 'Data de leitura inválida.' });
    }

    if (!VALID_STAGES.includes(stage)) {
      return res.status(400).json({ error: 'Etapa inválida.' });
    }

    const expKwh = Number(expected_kwh);
    const actKwh = Number(actual_kwh);

    if (!expKwh || expKwh <= 0) {
      return res.status(400).json({ error: 'Geração esperada (kWh) deve ser maior que zero.' });
    }
    if (Number.isNaN(actKwh) || actKwh < 0) {
      return res.status(400).json({ error: 'Geração real (kWh) deve ser zero ou maior.' });
    }

    const info = db.prepare(`
      INSERT INTO readings (client_id, reading_date, stage, expected_kwh, actual_kwh, observations)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(clientIdNum, reading_date, stage, expKwh, actKwh, String(observations).trim());

    const efficiency = actKwh / expKwh;
    res.status(201).json({
      id: info.lastInsertRowid,
      client_id: clientIdNum,
      reading_date,
      stage,
      expected_kwh: expKwh,
      actual_kwh: actKwh,
      efficiency,
      status: computeStatus(efficiency),
      observations: String(observations).trim()
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Erro ao salvar leitura.' });
  }
});

app.delete('/api/readings/:id', (req: Request, res: Response) => {
  const id = Number(req.params.id);
  if (!id) return res.status(400).json({ error: 'ID inválido.' });
  const info = db.prepare('DELETE FROM readings WHERE id = ?').run(id);
  if (info.changes === 0) return res.status(404).json({ error: 'Leitura não encontrada.' });
  res.json({ deleted: true });
});

app.listen(PORT, () => {
  console.log(`Solar Monitoring API running on http://localhost:${PORT}`);
});
