import { db } from '../database';
import { ClientRecord, InverterRecord, PlantRecord } from '../../domain/monitoring';

export interface OnboardingInverterInput {
  manufacturer: string;
  model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
  status: 'planned' | 'installed';
}

export type PlantOnboardingInput =
  | {
      mode: 'new_plant';
      client:
        | { mode: 'existing'; client_id: number }
        | {
            mode: 'new';
            name: string;
            document_type: 'CPF' | 'CNPJ';
            document_number: string;
          };
      plant: { name: string; sale_date: string };
      inverters: OnboardingInverterInput[];
    }
  | {
      mode: 'existing_plant';
      plant_id: number;
      inverters: OnboardingInverterInput[];
    };

export interface PlantOnboardingResult {
  client: ClientRecord;
  plant: PlantRecord;
  inverters: InverterRecord[];
}

export class OnboardingClientNotFoundError extends Error {
  constructor() {
    super('Cliente não encontrado.');
    this.name = 'OnboardingClientNotFoundError';
  }
}

export class OnboardingPlantNotFoundError extends Error {
  constructor() {
    super('Planta não encontrada.');
    this.name = 'OnboardingPlantNotFoundError';
  }
}

export function createPlantOnboarding(input: PlantOnboardingInput): PlantOnboardingResult {
  const create = db.transaction(() => {
    let clientId: number;
    let plantId: number;

    if (input.mode === 'existing_plant') {
      const existingPlant = db
        .prepare('SELECT id, client_id FROM plants WHERE id = ?')
        .get(input.plant_id) as { id: number; client_id: number } | undefined;
      if (!existingPlant) throw new OnboardingPlantNotFoundError();
      clientId = existingPlant.client_id;
      plantId = existingPlant.id;
    } else {
      if (input.client.mode === 'existing') {
        const existingClient = db
          .prepare('SELECT id FROM clients WHERE id = ?')
          .get(input.client.client_id) as { id: number } | undefined;
        if (!existingClient) throw new OnboardingClientNotFoundError();
        clientId = existingClient.id;
      } else {
        const clientResult = db
          .prepare(
            'INSERT INTO clients (name, document_type, document_number) VALUES (?, ?, ?)'
          )
          .run(
            input.client.name,
            input.client.document_type,
            input.client.document_number
          );
        clientId = Number(clientResult.lastInsertRowid);
      }

      const plantResult = db
        .prepare('INSERT INTO plants (client_id, name, sale_date) VALUES (?, ?, ?)')
        .run(clientId, input.plant.name, input.plant.sale_date);
      plantId = Number(plantResult.lastInsertRowid);
    }

    const insertInverter = db.prepare(`
      INSERT INTO inverters (
        plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status
      ) VALUES (?, ?, ?, ?, ?, ?)
    `);
    const inverterIds = input.inverters.map((inverter) =>
      Number(
        insertInverter.run(
          plantId,
          inverter.manufacturer,
          inverter.model,
          inverter.serial_number,
          inverter.dc_capacity_kwp,
          inverter.status
        ).lastInsertRowid
      )
    );

    const client = db
      .prepare('SELECT id, name, document_type, document_number, created_at FROM clients WHERE id = ?')
      .get(clientId) as ClientRecord;
    const plant = db
      .prepare(
        'SELECT id, client_id, name, sale_date, activation_date, created_at FROM plants WHERE id = ?'
      )
      .get(plantId) as PlantRecord;
    const getInverter = db.prepare(`
      SELECT id, plant_id, manufacturer, model, serial_number, dc_capacity_kwp, status, created_at
      FROM inverters WHERE id = ?
    `);
    const inverters = inverterIds.map((id) => getInverter.get(id) as InverterRecord);

    return { client, plant, inverters };
  });

  return create();
}
