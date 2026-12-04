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
    return findPlantById(id);
  });
  return activate();
}
