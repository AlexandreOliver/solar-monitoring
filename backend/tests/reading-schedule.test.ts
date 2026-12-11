import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReadingSchedule,
  cycleDateForStep,
  cycleStepForReadingDate,
  daysForCycleInterval,
  getReadingDateIssue,
  ReadingScheduleSource
} from '../src/domain/monitoring';

function source(
  overrides: Partial<ReadingScheduleSource> = {}
): ReadingScheduleSource {
  return {
    client_id: 1,
    client_name: 'Cliente',
    plant_id: 2,
    plant_name: 'Residência',
    activation_date: '2026-03-08',
    inverter_id: 3,
    manufacturer: 'Fabricante',
    model: 'Modelo',
    serial_number: 'SN-1',
    cycle_id: 1,
    cycle_number: 1,
    schedule_type: 'daily',
    started_at: '2026-03-08',
    interval_value: 1,
    interval_unit: 'day',
    reading_count: 7,
    recorded_step: null,
    ...overrides
  };
}

function semiannualSource(
  overrides: Partial<ReadingScheduleSource> = {}
): ReadingScheduleSource {
  return source({
    cycle_id: 2,
    cycle_number: 2,
    schedule_type: 'semiannual',
    interval_value: 6,
    interval_unit: 'month',
    reading_count: 2,
    ...overrides
  });
}

test('schedules missing daily and semiannual cycle readings', () => {
  const schedule = buildReadingSchedule(
    [
      source({ recorded_step: 1 }),
      source({ recorded_step: 2 }),
      source({ recorded_step: 6 }),
      source({ recorded_step: 7 }),
      semiannualSource({ recorded_step: 1 })
    ],
    '2026-03-10'
  );

  assert.deepEqual(
    schedule.map(({ stage, generation_date, due_date, schedule_type }) => ({
      stage,
      generation_date,
      due_date,
      schedule_type
    })),
    [
      {
        stage: 'Dia 3',
        generation_date: '2026-03-11',
        due_date: '2026-03-12',
        schedule_type: 'daily'
      },
      {
        stage: 'Dia 4',
        generation_date: '2026-03-12',
        due_date: '2026-03-13',
        schedule_type: 'daily'
      },
      {
        stage: 'Dia 5',
        generation_date: '2026-03-13',
        due_date: '2026-03-14',
        schedule_type: 'daily'
      },
      {
        stage: '1 Ano',
        generation_date: null,
        due_date: '2027-03-08',
        schedule_type: 'semiannual'
      }
    ]
  );
});

test('classifies daily and semiannual cycle readings by their due dates', () => {
  const schedule = buildReadingSchedule(
    [source({ activation_date: '2026-03-07', started_at: '2026-03-07' }), semiannualSource({
      activation_date: '2026-03-07',
      started_at: '2026-03-07'
    })],
    '2026-03-10'
  );

  assert.deepEqual(
    schedule
      .slice(0, 3)
      .map(({ stage, generation_date, due_date, status }) => ({
        stage,
        generation_date,
        due_date,
        status
      })),
    [
      {
        stage: 'Dia 1',
        generation_date: '2026-03-08',
        due_date: '2026-03-09',
        status: 'overdue'
      },
      {
        stage: 'Dia 2',
        generation_date: '2026-03-09',
        due_date: '2026-03-10',
        status: 'today'
      },
      {
        stage: 'Dia 3',
        generation_date: '2026-03-10',
        due_date: '2026-03-11',
        status: 'tomorrow'
      }
    ]
  );
  assert.equal(schedule.find((item) => item.stage === '6 Meses')?.due_date, '2026-09-07');
});

test('clamps semiannual cycle dates to the last day of the month', () => {
  const schedule = buildReadingSchedule(
    [
      semiannualSource({
        activation_date: '2026-08-31',
        started_at: '2026-08-31'
      })
    ],
    '2026-09-01'
  );

  assert.equal(schedule.find((item) => item.stage === '6 Meses')?.due_date, '2027-02-28');
});

test('uses one six-month interval for each semiannual reading', () => {
  assert.equal(daysForCycleInterval(6, 'month'), 180);
  assert.equal(
    cycleDateForStep('2026-08-31', 6, 'month', 1),
    '2027-02-28'
  );
  assert.equal(
    cycleDateForStep('2026-08-31', 6, 'month', 2),
    '2027-08-31'
  );
});

test('allows completed daily dates before cycle-window validation and keeps milestones unrestricted on creation', () => {
  assert.equal(
    getReadingDateIssue('Dia 1', '2026-03-01', '2026-02-28', '2026-03-10', 'create'),
    null
  );
  assert.equal(
    getReadingDateIssue('Dia 1', '2026-03-10', '2026-02-28', '2026-03-10', 'create'),
    'daily_date_not_complete'
  );
  assert.equal(
    getReadingDateIssue('Dia 1', '2026-03-11', '2026-02-28', '2026-03-10', 'create'),
    'daily_date_not_complete'
  );
  assert.equal(
    getReadingDateIssue('6 Meses', '2026-03-11', '2026-02-28', '2026-03-10', 'create'),
    null
  );
});

test('allows historical edits but rejects today and future dates', () => {
  assert.equal(
    getReadingDateIssue('Dia 1', '2026-03-09', '2026-02-28', '2026-03-10', 'edit'),
    null
  );
  assert.equal(
    getReadingDateIssue('6 Meses', '2026-03-10', '2026-02-28', '2026-03-10', 'edit'),
    'edit_date_not_past'
  );
  assert.equal(
    getReadingDateIssue('1 Ano', '2026-03-11', '2026-02-28', '2026-03-10', 'edit'),
    'edit_date_not_past'
  );
});

test('still rejects readings on or before activation', () => {
  assert.equal(
    getReadingDateIssue('Dia 1', '2026-03-08', '2026-03-08', '2026-03-10', 'create'),
    'activation_date'
  );
});

test('maps generation dates to cycle steps regardless of entry order', () => {
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-01', 1, 'day', 7), null);
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-02', 1, 'day', 7), 1);
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-05', 1, 'day', 7), 4);
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-08', 1, 'day', 7), 7);
});

test('rejects dates outside the configured daily cycle', () => {
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-09', 1, 'day', 7), null);
  assert.equal(cycleStepForReadingDate('invalid', '2026-12-02', 1, 'day', 7), null);
  assert.equal(cycleStepForReadingDate('2026-12-01', '2026-12-04', 2, 'day', 7), null);
});

test('maps daily cycle steps across month and leap-year boundaries', () => {
  assert.equal(cycleStepForReadingDate('2024-02-27', '2024-03-01', 1, 'day', 7), 3);
  assert.equal(cycleStepForReadingDate('2026-12-29', '2027-01-05', 1, 'day', 7), 7);
});
