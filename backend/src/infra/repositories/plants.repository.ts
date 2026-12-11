import { db } from '../database';
import { PlantRecord } from '../../domain/monitoring';

export function findAllPlants(): PlantRecord[] {
  return db.prepare(`
    SELECT id, client_id, name, sale_date, activation_date, created_at
    FROM plants
    ORDER BY name COLLATE NOCASE ASC
  `).all() as PlantRecord[];
}

export function findPlantById(id: number): PlantRecord | undefined {
  return db.prepare(`
    SELECT id, client_id, name, sale_date, activation_date, created_at
    FROM plants WHERE id = ?
  `).get(id) as PlantRecord | undefined;
}

export function insertPlant(input: {
  client_id: number;
  name: string;
  sale_date: string;
}): PlantRecord {
  const result = db.prepare(`
    INSERT INTO plants (client_id, name, sale_date) VALUES (?, ?, ?)
  `).run(input.client_id, input.name, input.sale_date);
  return findPlantById(Number(result.lastInsertRowid)) as PlantRecord;
}

export function updatePlant(input: {
  id: number;
  name: string;
  sale_date: string;
  activation_date?: string;
}): PlantRecord | undefined {
  const update = db.transaction(() => {
    const current = findPlantById(input.id);
    if (!current) return undefined;
    const activationDate = input.activation_date ?? current.activation_date;
    if (activationDate && activationDate < input.sale_date) {
      throw new Error('A ativação não pode ser anterior à data da venda.');
    }
    if (activationDate) {
      const earlierReading = db.prepare(`
        SELECT 1
        FROM readings r
        JOIN inverters i ON i.id = r.inverter_id
        WHERE i.plant_id = ? AND r.reading_date <= ?
        LIMIT 1
      `).get(input.id, activationDate);
      if (earlierReading) {
        throw new Error(
          'A data de ativação não pode coincidir com uma leitura existente nem ser posterior a ela.'
        );
      }
    }
    db.prepare(`
      UPDATE plants SET name = ?, sale_date = ?, activation_date = ? WHERE id = ?
    `).run(input.name, input.sale_date, activationDate, input.id);
    return findPlantById(input.id);
  });
  return update();
}

export function activatePlant(id: number, activationDate: string): PlantRecord | undefined {
  const activate = db.transaction(() => {
    const plant = findPlantById(id);
    if (!plant || plant.activation_date) return plant;
    db.prepare('UPDATE plants SET activation_date = ? WHERE id = ?').run(activationDate, id);
    db.prepare(`
      UPDATE inverters
      SET status = 'active'
      WHERE plant_id = ? AND status = 'installed'
    `).run(id);

    const activatedInverters = db.prepare(`
      SELECT id FROM inverters
      WHERE plant_id = ? AND status = 'active'
    `).all(id) as Array<{ id: number }>;
    const insertCycle = db.prepare(`
      INSERT INTO reading_cycles (
        inverter_id, cycle_number, cycle_type, started_at, status
      ) VALUES (?, 1, 'initial', ?, 'open')
    `);
    for (const inverter of activatedInverters) {
      const existingCycle = db.prepare(`
        SELECT id FROM reading_cycles
        WHERE inverter_id = ? AND cycle_number = 1
      `).get(inverter.id);
      if (!existingCycle) insertCycle.run(inverter.id, activationDate);
    }

    return findPlantById(id);
  });
  return activate();
}
