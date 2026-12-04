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

export interface Reading {
  id: number;
  client_id: number;
  client_name: string;
  capacity_kwp: number;
  reading_date: string;
  stage: Stage;
  expected_kwh: number;
  actual_kwh: number;
  efficiency: number;
  status: ReadingStatus;
  observations: string;
}

export interface ClientSummary {
  id: number;
  name: string;
  sale_date: string | null;
  capacity_kwp: number;
  estimated_kwh_daily: number;
  estimated_kwh_6_months: number;
  estimated_kwh_1_year: number;
  activation_date: string;
  inverter_model: string;
  notes: string;
  end_7_days_date: string;
  date_6_months: string;
  date_1_year: string;
  days_completed_count: number;
  avg_days_1_to_7: number | null;
  eff_6_months: number | null;
  eff_1_year: number | null;
  status_6_months: 'Concluído' | 'Pendente Hoje' | 'Aguardando Prazo';
  status_1_year: 'Concluído' | 'Pendente Hoje' | 'Aguardando Prazo';
  overall_status: 'Normal' | 'Acompanhar' | 'Verificar Usina' | 'Sem Leituras';
  total_readings: number;
}
