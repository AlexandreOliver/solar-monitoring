import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildReadingSchedule,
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
    schedule.map(({ stage, due_date, status }) => ({ stage, due_date, status })),
    [
      { stage: 'Dia 3', due_date: '2026-03-11', status: 'tomorrow' },
      { stage: 'Dia 4', due_date: '2026-03-12', status: 'upcoming' },
      { stage: 'Dia 5', due_date: '2026-03-13', status: 'upcoming' },
      { stage: '6 Meses', due_date: '2026-09-08', status: 'upcoming' },
      { stage: '1 Ano', due_date: '2027-03-08', status: 'upcoming' }
    ]
  );
});

test('classifies overdue, today and tomorrow independently', () => {
  const schedule = buildReadingSchedule(
    [source({ activation_date: '2026-03-08' })],
    '2026-03-10'
  );

  assert.deepEqual(
    schedule.slice(0, 3).map(({ stage, due_date, status }) => ({ stage, due_date, status })),
    [
      { stage: 'Dia 1', due_date: '2026-03-09', status: 'overdue' },
      { stage: 'Dia 2', due_date: '2026-03-10', status: 'today' },
      { stage: 'Dia 3', due_date: '2026-03-11', status: 'tomorrow' }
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
