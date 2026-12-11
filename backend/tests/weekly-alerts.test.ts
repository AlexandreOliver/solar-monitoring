import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ClientReadingRecord,
  computeStatus,
  InverterRecord,
  summarizeInverter
} from '../src/domain/monitoring';

const inverter: InverterRecord = {
  id: 1,
  plant_id: 1,
  manufacturer: 'Fabricante',
  model: 'Modelo',
  serial_number: 'SN-1',
  dc_capacity_kwp: 5,
  status: 'active',
  created_at: '2026-01-01 00:00:00'
};

function dailyReadings(
  efficiencies: number[],
  cycleNumber = 1,
  latestDailyCycleNumber = cycleNumber
): ClientReadingRecord[] {
  return efficiencies.map((efficiency, index) => ({
    id: cycleNumber * 10 + index + 1,
    inverter_id: inverter.id,
    reading_date: `2026-01-${String(index + 2).padStart(2, '0')}`,
    stage: `Dia ${index + 1}`,
    expected_kwh: 100,
    actual_kwh: 100 * efficiency,
    cycle_number: cycleNumber,
    cycle_step: index + 1,
    schedule_type: 'daily' as const,
    latest_daily_cycle_number: latestDailyCycleNumber
  }));
}

function semiannualReading(efficiency: number): ClientReadingRecord {
  return {
    id: 100,
    inverter_id: inverter.id,
    reading_date: '2026-07-01',
    stage: '6 Meses',
    expected_kwh: 100,
    actual_kwh: 100 * efficiency,
    cycle_number: 2,
    cycle_step: 1,
    schedule_type: 'semiannual' as const,
    latest_daily_cycle_number: 1
  };
}

function overallStatus(readings: ClientReadingRecord[]) {
  return summarizeInverter(inverter, '2026-01-01', readings, '2026-12-11').overall_status;
}

test('requires three of seven latest-cycle readings below 85% for aggregate attention', () => {
  assert.equal(overallStatus(dailyReadings([0.84, 0.84, 1, 1, 1, 1, 1])), 'Normal');
  assert.equal(overallStatus(dailyReadings([0.84, 0.84, 0.84, 1, 1, 1, 1])), 'Acompanhar');
  assert.equal(overallStatus(dailyReadings([0.85, 0.85, 0.85, 1, 1, 1, 1])), 'Normal');
});

test('requires three of seven latest-cycle readings below 50% for aggregate critical status', () => {
  assert.equal(overallStatus(dailyReadings([0.49, 0.49, 0.84, 1, 1, 1, 1])), 'Acompanhar');
  assert.equal(overallStatus(dailyReadings([0.49, 0.49, 0.49, 1, 1, 1, 1])), 'Verificar Usina');
  assert.equal(overallStatus(dailyReadings([0.5, 0.5, 0.5, 1, 1, 1, 1])), 'Acompanhar');
});

test('does not combine readings from separate cycles and uses the latest cycle only', () => {
  const readings = [
    ...dailyReadings([0.8, 0.8, 0.8, 1, 1, 1, 1], 1, 2),
    ...dailyReadings([0.8, 0.8, 1, 1, 1, 1, 1], 2, 2)
  ];
  assert.equal(overallStatus(readings), 'Normal');

  const latestCycleNotStarted = [
    ...dailyReadings([0.4, 0.4, 0.4, 0.4, 1, 1, 1], 1, 2),
    { ...semiannualReading(1), latest_daily_cycle_number: 2 }
  ];
  assert.equal(overallStatus(latestCycleNotStarted), 'Normal');
});

test('preserves individual reading categories and semiannual aggregate thresholds', () => {
  assert.equal(computeStatus(0.8), 'Atenção');
  assert.equal(computeStatus(0.49), 'Alerta Crítico');
  assert.equal(overallStatus([semiannualReading(0.8)]), 'Acompanhar');
  assert.equal(overallStatus([semiannualReading(0.49)]), 'Verificar Usina');
});
