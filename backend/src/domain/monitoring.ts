export type DocumentType = 'CPF' | 'CNPJ';
export type InverterStatus = 'planned' | 'installed' | 'active' | 'decommissioned';
export type ReadingStatus = 'OK' | 'Atenção' | 'Alerta Crítico';
export const VALID_STAGES = [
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
export const DAILY_STAGES = VALID_STAGES.slice(0, 7);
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

export interface ClientRecord {
  id: number;
  name: string;
  document_type: DocumentType;
  document_number: string;
  created_at: string;
}

export interface PlantRecord {
  id: number;
  client_id: number;
  name: string;
  sale_date: string;
  activation_date: string | null;
  created_at: string;
}

export interface InverterRecord {
  id: number;
  plant_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  dc_capacity_kwp: number;
  status: InverterStatus;
  created_at: string;
}

export interface ReadingRecord {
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
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  observations: string;
  cycle_id: number | null;
  cycle_step: number;
  schedule_type: ReadingScheduleType;
  cycle_number: number | null;
}

export interface ClientReadingRecord {
  id: number;
  inverter_id: number;
  reading_date: string;
  stage: string;
  expected_kwh: number;
  actual_kwh: number;
  cycle_number: number;
  cycle_step: number;
  schedule_type: ReadingScheduleType;
  latest_daily_cycle_number: number | null;
}

export interface InverterSummary extends InverterRecord {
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

export type ReadingScheduleType = 'daily' | 'semiannual';
export type ReadingIntervalUnit = 'day' | 'month';

export function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

export function normalizeDocument(type: DocumentType, value: string): string {
  return type === 'CPF'
    ? value.replace(/\D/g, '')
    : value.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function isValidCpf(value: string): boolean {
  if (!/^\d{11}$/.test(value) || /^(\d)\1{10}$/.test(value)) return false;
  const digits = [...value].map(Number);
  for (let length = 9; length <= 10; length += 1) {
    const sum = digits.slice(0, length).reduce((total, digit, index) => {
      return total + digit * (length + 1 - index);
    }, 0);
    const check = (sum * 10) % 11;
    if (digits[length] !== (check === 10 ? 0 : check)) return false;
  }
  return true;
}

function cnpjCharacterValue(character: string): number {
  return character.charCodeAt(0) - 48;
}

function calculateCnpjDigit(value: string): number {
  const weights =
    value.length === 12
      ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
      : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  const sum = [...value].reduce(
    (total, character, index) => total + cnpjCharacterValue(character) * weights[index],
    0
  );
  const remainder = sum % 11;
  return remainder < 2 ? 0 : 11 - remainder;
}

function isValidCnpj(value: string): boolean {
  if (!/^[A-Z0-9]{12}\d{2}$/.test(value) || /^(\w)\1{13}$/.test(value)) return false;
  const firstDigit = calculateCnpjDigit(value.slice(0, 12));
  const secondDigit = calculateCnpjDigit(`${value.slice(0, 12)}${firstDigit}`);
  return value.endsWith(`${firstDigit}${secondDigit}`);
}

export function isValidDocument(type: DocumentType, value: string): boolean {
  return type === 'CPF' ? isValidCpf(value) : isValidCnpj(value);
}

export function estimateExpectedKwh(capacityKwp: number, days: number): number {
  return Number(((capacityKwp * 114 * days) / 30).toFixed(2));
}

export function computeStatus(efficiency: number): ReadingStatus {
  if (efficiency >= 0.85) return 'OK';
  if (efficiency >= 0.7) return 'Atenção';
  return 'Alerta Crítico';
}

export function readingStageForCycle(
  scheduleType: ReadingScheduleType,
  intervalValue: number,
  intervalUnit: ReadingIntervalUnit,
  step: number
): string {
  if (!Number.isSafeInteger(step) || step < 1) {
    throw new Error('Número da leitura no ciclo inválido.');
  }
  if (scheduleType === 'daily') return `Dia ${step}`;
  if (intervalUnit === 'month') {
    const months = intervalValue * step;
    if (months === 6) return '6 Meses';
    if (months === 12) return '1 Ano';
    return `${months} Meses`;
  }
  return `Leitura ${step}`;
}

export function daysForCycleInterval(
  intervalValue: number,
  intervalUnit: ReadingIntervalUnit
): number {
  if (!Number.isSafeInteger(intervalValue) || intervalValue < 1) {
    throw new Error('Intervalo de ciclo inválido.');
  }
  return intervalUnit === 'month' ? intervalValue * 30 : intervalValue;
}

export function cycleStepForReadingDate(
  cycleStartedAt: string,
  readingDate: string,
  intervalValue: number,
  intervalUnit: ReadingIntervalUnit,
  readingCount: number
): number | null {
  if (!isValidIsoDate(cycleStartedAt) || !isValidIsoDate(readingDate)) return null;
  if (
    intervalUnit !== 'day' ||
    !Number.isSafeInteger(intervalValue) ||
    intervalValue < 1 ||
    !Number.isSafeInteger(readingCount) ||
    readingCount < 1
  ) return null;

  const cycleStart = new Date(`${cycleStartedAt}T00:00:00.000Z`);
  const generationDate = new Date(`${readingDate}T00:00:00.000Z`);
  const dayOffset = Math.round(
    (generationDate.getTime() - cycleStart.getTime()) / 86400000
  );
  if (dayOffset < intervalValue || dayOffset % intervalValue !== 0) return null;
  const step = dayOffset / intervalValue;
  return step <= readingCount ? step : null;
}

export type ReadingDateIssue =
  | 'activation_date'
  | 'daily_date_not_complete'
  | 'edit_date_not_past';

export function getReadingDateIssue(
  stage: string,
  readingDate: string,
  activationDate: string,
  today: string,
  operation: 'create' | 'edit'
): ReadingDateIssue | null {
  if (readingDate <= activationDate) return 'activation_date';
  if (operation === 'edit' && readingDate >= today) return 'edit_date_not_past';
  if (
    operation === 'create' &&
    DAILY_STAGES.includes(stage) &&
    readingDate >= today
  ) {
    return 'daily_date_not_complete';
  }
  return null;
}

function addMonths(date: Date, months: number): Date {
  const result = new Date(date);
  const day = result.getUTCDate();
  result.setUTCDate(1);
  result.setUTCMonth(result.getUTCMonth() + months);
  const lastDay = new Date(Date.UTC(result.getUTCFullYear(), result.getUTCMonth() + 1, 0)).getUTCDate();
  result.setUTCDate(Math.min(day, lastDay));
  return result;
}

function formatDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
}

export type ReadingScheduleStatus = 'overdue' | 'today' | 'tomorrow' | 'upcoming';

export interface ReadingScheduleSource {
  client_id: number;
  client_name: string;
  plant_id: number;
  plant_name: string;
  activation_date: string;
  inverter_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  cycle_id: number | null;
  cycle_number: number | null;
  schedule_type: ReadingScheduleType | null;
  started_at: string | null;
  interval_value: number | null;
  interval_unit: ReadingIntervalUnit | null;
  reading_count: number | null;
  recorded_step: number | null;
}

export interface ScheduledReading {
  client_id: number;
  client_name: string;
  plant_id: number;
  plant_name: string;
  activation_date: string;
  inverter_id: number;
  manufacturer: string;
  model: string;
  serial_number: string | null;
  stage: string;
  cycle_id: number;
  cycle_number: number | null;
  cycle_step: number;
  schedule_type: ReadingScheduleType;
  generation_date: string | null;
  due_date: string;
  status: ReadingScheduleStatus;
}

export function cycleDateForStep(
  cycleStartedAt: string,
  intervalValue: number,
  intervalUnit: ReadingIntervalUnit,
  step: number
): string {
  if (!isValidIsoDate(cycleStartedAt)) {
    throw new Error('Data inicial do ciclo inválida.');
  }
  if (!Number.isSafeInteger(intervalValue) || intervalValue < 1) {
    throw new Error('Intervalo de ciclo inválido.');
  }
  if (!Number.isSafeInteger(step) || step < 1) {
    throw new Error('Número da leitura no ciclo inválido.');
  }
  if (intervalUnit !== 'day' && intervalUnit !== 'month') {
    throw new Error('Unidade de intervalo inválida.');
  }

  const start = new Date(`${cycleStartedAt}T00:00:00.000Z`);
  const offset = intervalValue * step;
  if (intervalUnit === 'day') {
    return formatDate(addDays(start, offset));
  }
  return formatDate(addMonths(start, offset));
}

function datesForCycleStep(
  source: ReadingScheduleSource,
  step: number
): { generationDate: string | null; actionDate: string } {
  if (
    source.started_at === null ||
    source.interval_value === null ||
    source.interval_unit === null ||
    source.schedule_type === null
  ) {
    throw new Error('Configuração do ciclo incompleta.');
  }
  const cycleDate = cycleDateForStep(
    source.started_at,
    source.interval_value,
    source.interval_unit,
    step
  );
  if (source.schedule_type === 'daily') {
    const generationDate = new Date(`${cycleDate}T00:00:00.000Z`);
    return {
      generationDate: cycleDate,
      actionDate: formatDate(addDays(generationDate, 1))
    };
  }
  return { generationDate: null, actionDate: cycleDate };
}

function scheduleStatus(dueDate: string, today: string): ReadingScheduleStatus {
  if (dueDate < today) return 'overdue';
  if (dueDate === today) return 'today';
  if (dueDate === formatDate(addDays(new Date(`${today}T00:00:00.000Z`), 1))) {
    return 'tomorrow';
  }
  return 'upcoming';
}

export function buildReadingSchedule(
  sources: ReadingScheduleSource[],
  today: string
): ScheduledReading[] {
  const cycles = new Map<number, {
    source: ReadingScheduleSource;
    recordedSteps: Set<number>;
  }>();

  for (const source of sources) {
    const cycleId = source.cycle_id;
    if (cycleId === null || source.schedule_type === null) continue;
    let cycle = cycles.get(cycleId);
    if (!cycle) {
      cycle = { source, recordedSteps: new Set<number>() };
      cycles.set(cycleId, cycle);
    }
    if (source.recorded_step !== null) cycle.recordedSteps.add(source.recorded_step);
  }

  return [...cycles.values()]
    .flatMap(({ source, recordedSteps }) => {
      const cycleId = source.cycle_id;
      const scheduleType = source.schedule_type;
      const intervalValue = source.interval_value;
      const intervalUnit = source.interval_unit;
      const readingCount = source.reading_count;
      if (
        cycleId === null ||
        readingCount === null ||
        intervalValue === null ||
        intervalUnit === null ||
        scheduleType === null
      ) return [];
      return Array.from({ length: readingCount }, (_, index) => index + 1)
        .filter((step) => !recordedSteps.has(step))
        .map((step) => {
          const { generationDate, actionDate } = datesForCycleStep(source, step);
          return {
            client_id: source.client_id,
            client_name: source.client_name,
            plant_id: source.plant_id,
            plant_name: source.plant_name,
            activation_date: source.activation_date,
            inverter_id: source.inverter_id,
            manufacturer: source.manufacturer,
            model: source.model,
            serial_number: source.serial_number,
            stage: readingStageForCycle(scheduleType, intervalValue, intervalUnit, step),
            cycle_id: cycleId,
            cycle_number: source.cycle_number,
            cycle_step: step,
            schedule_type: scheduleType,
            generation_date: generationDate,
            due_date: actionDate,
            status: scheduleStatus(actionDate, today)
          };
        });
    })
    .sort(
      (left, right) =>
        left.due_date.localeCompare(right.due_date) ||
        left.client_name.localeCompare(right.client_name) ||
        left.plant_name.localeCompare(right.plant_name) ||
        left.inverter_id - right.inverter_id ||
        left.cycle_id - right.cycle_id ||
        left.cycle_step - right.cycle_step
    );
}

function averageEfficiency(
  readings: ClientReadingRecord[],
  stages: string[]
): number | null {
  const selected = readings.filter((reading) => stages.includes(reading.stage));
  if (!selected.length) return null;
  const expected = selected.reduce((total, reading) => total + reading.expected_kwh, 0);
  const actual = selected.reduce((total, reading) => total + reading.actual_kwh, 0);
  return expected > 0 ? actual / expected : null;
}

function milestoneStatus(
  inverterStatus: InverterStatus,
  activationDate: string | null,
  dueDate: string | null,
  hasReading: boolean,
  today: string
): MilestoneStatus {
  if (inverterStatus === 'planned') return 'Planejado';
  if (inverterStatus === 'installed') return 'Aguardando Vistoria';
  if (inverterStatus === 'decommissioned') return 'Desativado';
  if (!activationDate) return 'Aguardando Ativação';
  if (hasReading) return 'Concluído';
  if (!dueDate || dueDate > today) return 'Aguardando Prazo';
  return 'Pendente Hoje';
}

export function summarizeInverter(
  inverter: InverterRecord,
  activationDate: string | null,
  readings: ClientReadingRecord[],
  today: string
): InverterSummary {
  const dailyStages = ['Dia 1', 'Dia 2', 'Dia 3', 'Dia 4', 'Dia 5', 'Dia 6', 'Dia 7'];
  const dayReadings = readings.filter((reading) => dailyStages.includes(reading.stage));
  const efficiency = (reading: ClientReadingRecord) =>
    reading.expected_kwh > 0 ? reading.actual_kwh / reading.expected_kwh : null;
  const dayEfficiencies = dayReadings.map(efficiency).filter((value): value is number => value !== null);
  const latestDailyCycleNumber = readings.find(
    (reading) => reading.latest_daily_cycle_number !== null
  )?.latest_daily_cycle_number;
  const latestCycleDayEfficiencies = readings
    .filter(
      (reading) =>
        reading.schedule_type === 'daily' &&
        latestDailyCycleNumber !== null &&
        latestDailyCycleNumber !== undefined &&
        reading.cycle_number === latestDailyCycleNumber
    )
    .map(efficiency)
    .filter((value): value is number => value !== null);
  const avgDays = dayEfficiencies.length
    ? dayEfficiencies.reduce((total, value) => total + value, 0) / dayEfficiencies.length
    : null;
  const eff6Months = averageEfficiency(readings, ['6 Meses']);
  const eff1Year = averageEfficiency(readings, ['1 Ano']);
  const activation = activationDate ? new Date(`${activationDate}T00:00:00.000Z`) : null;
  const end7DaysDate = activation ? addDays(activation, 7) : null;
  const date6Months = activation ? addMonths(activation, 6) : null;
  const date1Year = activation ? addMonths(activation, 12) : null;
  const hasCritical =
    latestCycleDayEfficiencies.filter((value) => value < 0.5).length >= 3 ||
    (eff6Months !== null && eff6Months < 0.7) ||
    (eff1Year !== null && eff1Year < 0.7);
  const hasWarning =
    latestCycleDayEfficiencies.filter((value) => value < 0.85).length >= 3 ||
    (eff6Months !== null && eff6Months >= 0.7 && eff6Months < 0.85) ||
    (eff1Year !== null && eff1Year >= 0.7 && eff1Year < 0.85);

  let overallStatus: OverallStatus;
  if (inverter.status === 'planned') overallStatus = 'Planejado';
  else if (inverter.status === 'installed') overallStatus = 'Aguardando Vistoria';
  else if (inverter.status === 'decommissioned') overallStatus = 'Desativado';
  else if (!readings.length) overallStatus = 'Sem Leituras';
  else if (hasCritical) overallStatus = 'Verificar Usina';
  else if (hasWarning) overallStatus = 'Acompanhar';
  else overallStatus = 'Normal';

  return {
    ...inverter,
    estimated_kwh_daily: estimateExpectedKwh(inverter.dc_capacity_kwp, 1),
    estimated_kwh_6_months: estimateExpectedKwh(inverter.dc_capacity_kwp, 180),
    estimated_kwh_1_year: estimateExpectedKwh(inverter.dc_capacity_kwp, 180),
    end_7_days_date: end7DaysDate ? formatDate(end7DaysDate) : null,
    date_6_months: date6Months ? formatDate(date6Months) : null,
    date_1_year: date1Year ? formatDate(date1Year) : null,
    days_completed_count: new Set(dayReadings.map((reading) => reading.stage)).size,
    avg_days_1_to_7: avgDays,
    eff_6_months: eff6Months,
    eff_1_year: eff1Year,
    status_6_months: milestoneStatus(
      inverter.status,
      activationDate,
      date6Months ? formatDate(date6Months) : null,
      eff6Months !== null,
      today
    ),
    status_1_year: milestoneStatus(
      inverter.status,
      activationDate,
      date1Year ? formatDate(date1Year) : null,
      eff1Year !== null,
      today
    ),
    overall_status: overallStatus,
    total_readings: readings.length
  };
}

export function summarizeStatuses(statuses: OverallStatus[]): OverallStatus {
  if (!statuses.length) return 'Sem Inversores';
  const priority: OverallStatus[] = [
    'Verificar Usina',
    'Acompanhar',
    'Normal',
    'Sem Leituras',
    'Aguardando Vistoria',
    'Planejado',
    'Desativado'
  ];
  return priority.find((status) => statuses.includes(status)) ?? 'Sem Inversores';
}
