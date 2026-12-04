export const VALID_STAGES = [
  'Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7',
  '6 Meses', '1 Ano'
] as const;

export type Stage = (typeof VALID_STAGES)[number];
export type ReadingStatus = 'OK' | 'Atenção' | 'Alerta Crítico';

export interface ClientRecord {
  id: number;
  name: string;
  sale_date: string | null;
  capacity_kwp: number;
  activation_date: string;
  inverter_model: string;
  notes: string;
  created_at: string;
}

export interface ClientReadingRecord {
  id: number;
  client_id: number;
  reading_date: string;
  stage: Stage;
  expected_kwh: number;
  actual_kwh: number;
}

export interface ReadingRecord extends ClientReadingRecord {
  client_name: string;
  capacity_kwp: number;
  observations: string;
  created_at: string;
}

export function computeStatus(efficiency: number): ReadingStatus {
  if (efficiency >= 0.85) return 'OK';
  if (efficiency >= 0.70) return 'Atenção';
  return 'Alerta Crítico';
}

export function estimateExpectedKwh(capacityKwp: number, stage: Stage): number {
  const estimatedMonthlyKwh = capacityKwp * 114;
  if (stage.startsWith('Dia ')) return estimatedMonthlyKwh / 30;
  if (stage === '6 Meses') return estimatedMonthlyKwh * 6;
  return estimatedMonthlyKwh * 12;
}

export function addMonthsIso(isoDate: string, monthsToAdd: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1 + monthsToAdd, day));
  return formatIsoDate(date);
}

export function addDaysIso(isoDate: string, daysToAdd: number): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day + daysToAdd));
  return formatIsoDate(date);
}

export function summarizeClient(
  client: ClientRecord,
  readings: ClientReadingRecord[],
  todayIso: string
) {
  const enrichedReadings = readings.map((reading) => {
    const efficiency = reading.expected_kwh > 0
      ? reading.actual_kwh / reading.expected_kwh
      : 0;
    return { ...reading, efficiency, status: computeStatus(efficiency) };
  });

  const dayReadings = enrichedReadings.filter((reading) => reading.stage.startsWith('Dia '));
  const averageEfficiency = (items: typeof enrichedReadings) =>
    items.length > 0
      ? items.reduce((total, reading) => total + reading.efficiency, 0) / items.length
      : null;

  const sixMonthReadings = enrichedReadings.filter((reading) => reading.stage === '6 Meses');
  const oneYearReadings = enrichedReadings.filter((reading) => reading.stage === '1 Ano');
  const efficiencySixMonths = averageEfficiency(sixMonthReadings);
  const efficiencyOneYear = averageEfficiency(oneYearReadings);
  const dateSixMonths = addMonthsIso(client.activation_date, 6);
  const dateOneYear = addMonthsIso(client.activation_date, 12);

  const hasCritical = enrichedReadings.some((reading) => reading.status === 'Alerta Crítico');
  const hasWarning = enrichedReadings.some((reading) => reading.status === 'Atenção');

  return {
    ...client,
    estimated_kwh_daily: estimateExpectedKwh(client.capacity_kwp, 'Dia 1'),
    estimated_kwh_6_months: estimateExpectedKwh(client.capacity_kwp, '6 Meses'),
    estimated_kwh_1_year: estimateExpectedKwh(client.capacity_kwp, '1 Ano'),
    end_7_days_date: addDaysIso(client.activation_date, 6),
    date_6_months: dateSixMonths,
    date_1_year: dateOneYear,
    days_completed_count: new Set(dayReadings.map((reading) => reading.stage)).size,
    avg_days_1_to_7: averageEfficiency(dayReadings),
    eff_6_months: efficiencySixMonths,
    eff_1_year: efficiencyOneYear,
    status_6_months: getMilestoneStatus(efficiencySixMonths, todayIso, dateSixMonths),
    status_1_year: getMilestoneStatus(efficiencyOneYear, todayIso, dateOneYear),
    overall_status: hasCritical
      ? 'Verificar Usina'
      : hasWarning
      ? 'Acompanhar'
      : enrichedReadings.length > 0
      ? 'Normal'
      : 'Sem Leituras',
    total_readings: enrichedReadings.length
  };
}

function getMilestoneStatus(
  efficiency: number | null,
  todayIso: string,
  milestoneDate: string
): 'Concluído' | 'Pendente Hoje' | 'Aguardando Prazo' {
  if (efficiency !== null) return 'Concluído';
  return todayIso >= milestoneDate ? 'Pendente Hoje' : 'Aguardando Prazo';
}

function formatIsoDate(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
