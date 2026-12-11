import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReadingSchedule,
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
    recorded_stage: null,
    cycle_id: 1,
    cycle_number: 1,
    ...overrides
  };
}

test('schedules missing daily stages from the day after activation', () => {
  const schedule = buildReadingSchedule(
    [
      source({ recorded_stage: 'Dia 1' }),
      source({ recorded_stage: 'Dia 2' }),
      source({ recorded_stage: 'Dia 6' }),
      source({ recorded_stage: 'Dia 7' })
    ],
    '2026-03-10'
  );

  assert.deepEqual(
    schedule.map(({ stage, generation_date, due_date, status }) => ({
      stage,
      generation_date,
      due_date,
      status
    })),
    [
      {
        stage: 'Dia 3',
        generation_date: '2026-03-11',
        due_date: '2026-03-12',
        status: 'upcoming'
      },
      {
        stage: 'Dia 4',
        generation_date: '2026-03-12',
        due_date: '2026-03-13',
        status: 'upcoming'
      },
      {
        stage: 'Dia 5',
        generation_date: '2026-03-13',
        due_date: '2026-03-14',
        status: 'upcoming'
      },
      {
        stage: '6 Meses',
        generation_date: null,
        due_date: '2026-09-08',
        status: 'upcoming'
      },
      {
        stage: '1 Ano',
        generation_date: null,
        due_date: '2027-03-08',
        status: 'upcoming'
      }
    ]
  );
});

test('classifies overdue, today and tomorrow independently', () => {
  const schedule = buildReadingSchedule(
    [source({ activation_date: '2026-03-07' })],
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
});

test('uses the last day of a month for six-month milestones', () => {
  const schedule = buildReadingSchedule(
    [source({ activation_date: '2026-08-31' })],
    '2026-09-01'
  );

  assert.equal(
    schedule.find((item) => item.stage === '6 Meses')?.due_date,
    '2027-02-28'
  );
});

test('allows any completed daily date and keeps milestones unrestricted on creation', () => {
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
