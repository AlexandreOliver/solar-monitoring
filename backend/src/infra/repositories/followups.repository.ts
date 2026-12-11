import { db } from '../database';
import { summarizeInverter } from '../../domain/monitoring';

export type FollowupStatus = 'open' | 'monitoring' | 'resolved';
export type FollowupActionType = 'cleaning' | 'inspection' | 'diagnosis' | 'customer_contact' | 'configuration' | 'repair' | 'other';
export type FollowupActionResult = 'resolved' | 'monitoring' | 'not_resolved';

export function syncAllInverterFollowups(): void {
  const today = new Date().toISOString().slice(0, 10);
  const inverters = db.prepare(`
    SELECT i.id, i.plant_id, i.manufacturer, i.model, i.serial_number,
      i.dc_capacity_kwp, i.status, i.created_at,
      p.activation_date
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
  `).all() as Array<any>;

  const readings = db.prepare(`
    SELECT id, inverter_id, reading_date, stage, expected_kwh, actual_kwh
    FROM readings
  `).all() as Array<any>;

  const sync = db.transaction(() => {
    for (const inverter of inverters) {
      const inverterReadings = readings.filter((reading) => reading.inverter_id === inverter.id);
      const summary = summarizeInverter(inverter, inverter.activation_date, inverterReadings, today);
      const problematic = summary.overall_status === 'Acompanhar' || summary.overall_status === 'Verificar Usina';
      if (!problematic) continue;

      const active = db.prepare(`
        SELECT id FROM inverter_followups
        WHERE inverter_id = ? AND status IN ('open', 'monitoring')
        LIMIT 1
      `).get(inverter.id);

      if (!active) {
        const resolved = db.prepare(`
          SELECT id FROM inverter_followups
          WHERE inverter_id = ? AND status = 'resolved'
          ORDER BY resolved_at DESC, id DESC
          LIMIT 1
        `).get(inverter.id);
        if (!resolved) {
          db.prepare(`
            INSERT INTO inverter_followups (inverter_id, status)
            VALUES (?, 'open')
          `).run(inverter.id);
        }
      }
    }
  });
  sync();
}

export function syncInverterFollowup(inverterId: number): void {
  syncAllInverterFollowups();
  void inverterId;
}

export function findFollowups(filters: { status?: string; situation?: string; query?: string } = {}) {
  const rows = db.prepare(`
    SELECT
      f.id, f.inverter_id, f.status, f.opened_at, f.resolved_at,
      f.final_observation, f.updated_at,
      c.id AS client_id, c.name AS client_name,
      p.id AS plant_id, p.name AS plant_name,
      i.manufacturer, i.model AS inverter_model, i.serial_number,
      i.dc_capacity_kwp, i.status AS inverter_status,
      p.activation_date,
      (SELECT COUNT(*) FROM followup_actions a WHERE a.followup_id = f.id) AS action_count,
      (SELECT a.action_date FROM followup_actions a WHERE a.followup_id = f.id ORDER BY a.action_date DESC, a.id DESC LIMIT 1) AS last_action_date,
      (SELECT r.stage FROM readings r WHERE r.inverter_id = i.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_stage,
      (SELECT r.reading_date FROM readings r WHERE r.inverter_id = i.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_reading_date,
      (SELECT r.actual_kwh FROM readings r WHERE r.inverter_id = i.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_actual_kwh,
      (SELECT r.expected_kwh FROM readings r WHERE r.inverter_id = i.id ORDER BY r.reading_date DESC, r.id DESC LIMIT 1) AS last_expected_kwh
    FROM inverter_followups f
    JOIN inverters i ON i.id = f.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    WHERE 1=1
  `).all() as Array<any>;

  const today = new Date().toISOString().slice(0, 10);
  return rows
    .map((row) => {
      const readings = db.prepare(`
        SELECT id, inverter_id, reading_date, stage, expected_kwh, actual_kwh
        FROM readings WHERE inverter_id = ?
      `).all(row.inverter_id) as Array<any>;
      const inverter = db.prepare(`
        SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
        FROM inverters WHERE id = ?
      `).get(row.inverter_id) as any;
      const summary = summarizeInverter(inverter, row.activation_date, readings, today);
      return { ...row, situation: summary.overall_status };
    })
    .filter((row) => !filters.status || filters.status === 'ALL' || row.status === filters.status)
    .filter((row) => !filters.situation || filters.situation === 'ALL' || row.situation === filters.situation)
    .filter((row) => {
      if (!filters.query) return true;
      const haystack = `${row.client_name} ${row.plant_name} ${row.manufacturer} ${row.inverter_model} ${row.serial_number || ''}`.toLowerCase();
      return haystack.includes(filters.query.toLowerCase());
    })
    .sort((left, right) => {
      const priority = left.situation === 'Verificar Usina' ? 0 : left.situation === 'Acompanhar' ? 1 : 2;
      const rightPriority = right.situation === 'Verificar Usina' ? 0 : right.situation === 'Acompanhar' ? 1 : 2;
      return priority - rightPriority || right.opened_at.localeCompare(left.opened_at);
    });
}

export function findFollowupById(id: number) {
  const followup = db.prepare(`
    SELECT
      f.id, f.inverter_id, f.status, f.opened_at, f.resolved_at,
      f.final_observation, f.updated_at,
      c.id AS client_id, c.name AS client_name,
      p.id AS plant_id, p.name AS plant_name,
      i.manufacturer, i.model AS inverter_model, i.serial_number,
      i.dc_capacity_kwp, i.status AS inverter_status, p.activation_date
    FROM inverter_followups f
    JOIN inverters i ON i.id = f.inverter_id
    JOIN plants p ON p.id = i.plant_id
    JOIN clients c ON c.id = p.client_id
    WHERE f.id = ?
  `).get(id) as any;
  if (!followup) return undefined;

  const readings = db.prepare(`
    SELECT id, reading_date, stage, expected_kwh, actual_kwh, observations
    FROM readings WHERE inverter_id = ? ORDER BY reading_date DESC, id DESC
  `).all(followup.inverter_id);
  const actions = db.prepare(`
    SELECT id, followup_id, action_date, action_type, description, result, created_at
    FROM followup_actions WHERE followup_id = ? ORDER BY action_date DESC, id DESC
  `).all(id);

  return { ...followup, readings, actions };
}

export function addFollowupAction(input: {
  followupId: number;
  actionDate: string;
  actionType: FollowupActionType;
  description: string;
  result: FollowupActionResult;
}) {
  const add = db.transaction(() => {
    const followup = db.prepare('SELECT id FROM inverter_followups WHERE id = ?').get(input.followupId) as { id: number } | undefined;
    if (!followup) return undefined;

    const action = db.prepare(`
      INSERT INTO followup_actions (followup_id, action_date, action_type, description, result)
      VALUES (?, ?, ?, ?, ?)
    `).run(input.followupId, input.actionDate, input.actionType, input.description, input.result);

    if (input.result === 'resolved') {
      db.prepare(`
        UPDATE inverter_followups
        SET status = 'resolved', resolved_at = ?, final_observation = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.actionDate, input.description, input.followupId);
    } else {
      db.prepare(`
        UPDATE inverter_followups
        SET status = 'monitoring', resolved_at = NULL, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.followupId);
    }

    return db.prepare('SELECT * FROM followup_actions WHERE id = ?').get(action.lastInsertRowid);
  });
  return add();
}

export function updateFollowupStatus(input: {
  followupId: number;
  status: FollowupStatus;
  finalObservation?: string;
}) {
  const update = db.transaction(() => {
    if (input.status === 'resolved') {
      db.prepare(`
        UPDATE inverter_followups
        SET status = 'resolved', resolved_at = date('now'), final_observation = ?, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.finalObservation?.trim() || '', input.followupId);
    } else {
      db.prepare(`
        UPDATE inverter_followups
        SET status = ?, resolved_at = NULL, updated_at = datetime('now')
        WHERE id = ?
      `).run(input.status, input.followupId);
    }
    return db.prepare('SELECT * FROM inverter_followups WHERE id = ?').get(input.followupId);
  });
  return update();
}
