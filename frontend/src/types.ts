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

export type ReadingCycleStatus = 'open' | 'completed';
export type ReadingCycleType = 'initial' | 'followup';
export type ReadingScheduleType = 'daily' | 'semiannual';
export type ReadingIntervalUnit = 'day' | 'month';

export interface ReadingCycle {
  id: number;
  inverter_id: number;
  cycle_number: number;
  cycle_type: ReadingCycleType;
  schedule_type: ReadingScheduleType;
  interval_value: number;
  interval_unit: ReadingIntervalUnit;
  reading_count: number;
  started_at: string;
  completed_at: string | null;
  status: ReadingCycleStatus;
  source_followup_id: number | null;
  recorded_readings: number;
}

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
  cycle_id: number | null;
  cycle_step: number;
  schedule_type: ReadingScheduleType;
  cycle_number: number | null;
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
  cycle_id: number | null;
  cycle_number: number | null;
  cycle_step: number;
  schedule_type: ReadingScheduleType;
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

export type FollowupStatus = 'open' | 'monitoring' | 'resolved';
export type FollowupActionType = 'cleaning' | 'inspection' | 'diagnosis' | 'customer_contact' | 'configuration' | 'repair' | 'other';
export type FollowupActionResult = 'resolved' | 'monitoring' | 'not_resolved';

export interface FollowupAction {
  id: number;
  followup_id: number;
  action_date: string;
  action_type: FollowupActionType;
  description: string;
  result: FollowupActionResult;
  created_at: string;
}

export interface FollowupSummary {
  id: number;
  inverter_id: number;
  status: FollowupStatus;
  opened_at: string;
  resolved_at: string | null;
  final_observation: string;
  updated_at: string;
  client_id: number;
  client_name: string;
  plant_id: number;
  plant_name: string;
  manufacturer: string;
  inverter_model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
  inverter_status: InverterStatus;
  activation_date: string | null;
  action_count: number;
  last_action_date: string | null;
  last_stage: string | null;
  last_reading_date: string | null;
  last_actual_kwh: number | null;
  last_expected_kwh: number | null;
  situation: OverallStatus;
}

export interface FollowupDetail extends FollowupSummary {
  readings: Array<{
    id: number;
    reading_date: string;
    stage: Stage;
    expected_kwh: number;
    actual_kwh: number;
    observations: string;
  }>;
  actions: FollowupAction[];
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
