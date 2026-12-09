export type Stage =
  | 'Dia 1'
  | 'Dia 2'
  | 'Dia 3'
  | 'Dia 4'
  | 'Dia 5'
  | 'Dia 6'
  | 'Dia 7'
  | '6 Meses'
  | '1 Ano';

export const STAGES: Stage[] = [
  'Dia 1',
  'Dia 2',
  'Dia 3',
  'Dia 4',
  'Dia 5',
  'Dia 6',
  'Dia 7',
  '6 Meses',
  '1 Ano'
];

export type ReadingStatus = 'OK' | 'Atenção' | 'Alerta Crítico';
export type DocumentType = 'CPF' | 'CNPJ';
export type InverterStatus = 'planned' | 'installed' | 'active' | 'decommissioned';
export type InitialInverterStatus = 'planned' | 'installed';
export type OverallStatus =
  | 'Normal'
  | 'Acompanhar'
  | 'Verificar Usina'
  | 'Sem Leituras'
  | 'Aguardando Vistoria'
  | 'Planejado'
  | 'Desativado'
  | 'Sem Inversores';
export type MilestoneStatus =
  | 'Concluído'
  | 'Pendente Hoje'
  | 'Aguardando Prazo'
  | 'Aguardando Ativação'
  | 'Aguardando Vistoria'
  | 'Planejado'
  | 'Desativado';

export interface Reading {
  id: number;
  inverter_id: number;
  client_id: number;
  client_name: string;
  plant_id: number;
  plant_name: string;
  manufacturer: string;
  inverter_model: string;
  serial_number: string;
  dc_capacity_kwp: number;
  reading_date: string;
  stage: Stage;
  expected_kwh: number;
  actual_kwh: number;
  efficiency: number;
  status: ReadingStatus;
  observations: string;
}

export interface ReadingScheduleItem {
  client_id: number;
  client_name: string;
  plant_id: number;
  plant_name: string;
  activation_date: string;
  inverter_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  stage: Stage;
  generation_date: string | null;
  due_date: string;
  status: 'overdue' | 'today' | 'tomorrow' | 'upcoming';
}

export interface InverterSummary {
  id: number;
  plant_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
  status: InverterStatus;
  created_at: string;
  estimated_kwh_daily: number;
  estimated_kwh_6_months: number;
  estimated_kwh_1_year: number;
  end_7_days_date: string | null;
  date_6_months: string | null;
  date_1_year: string | null;
  days_completed_count: number;
  avg_days_1_to_7: number | null;
  eff_6_months: number | null;
  eff_1_year: number | null;
  status_6_months: MilestoneStatus;
  status_1_year: MilestoneStatus;
  overall_status: OverallStatus;
  total_readings: number;
}

export interface PlantSummary {
  id: number;
  client_id: number;
  name: string;
  sale_date: string;
  activation_date: string | null;
  created_at: string;
  total_capacity_kwp: number;
  overall_status: OverallStatus;
  inverters: InverterSummary[];
}

export interface ClientSummary {
  id: number;
  name: string;
  document_type: DocumentType;
  document_masked: string;
  created_at: string;
  total_capacity_kwp: number;
  overall_status: OverallStatus;
  plants: PlantSummary[];
}

export interface DiagramImportPreview {
  client_name: string | null;
  inverters: Array<{
    manufacturer: string;
    model: string;
    dc_capacity_kwp: number | null;
  }>;
}

export type PlantOnboardingInput =
  | {
      mode: 'new_plant';
      client:
        | { mode: 'existing'; client_id: number }
        | {
            mode: 'new';
            name: string;
            document_type: DocumentType;
            document_number: string;
          };
      plant: { name: string; sale_date: string };
      inverters: Array<{
        manufacturer: string;
        model: string;
        serial_number: string;
        dc_capacity_kwp: number;
        status: InitialInverterStatus;
      }>;
    }
  | {
      mode: 'existing_plant';
      plant_id: number;
      inverters: Array<{
        manufacturer: string;
        model: string;
        serial_number: string;
        dc_capacity_kwp: number;
        status: InitialInverterStatus;
      }>;
    };
