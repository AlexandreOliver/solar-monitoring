import Database from 'better-sqlite3';

interface AffectedInverter {
  inverter_id: number;
  activation_date: string;
}

export function migrateReadingScheduleV2(db: Database.Database): void {
  const unexpectedActivationDateReading = db.prepare(`
    SELECT r.inverter_id
    FROM readings r
    JOIN inverters i ON i.id = r.inverter_id
    JOIN plants p ON p.id = i.plant_id
    WHERE r.reading_date = p.activation_date AND r.stage <> 'Dia 1'
    LIMIT 1
  `).get() as { inverter_id: number } | undefined;
  if (unexpectedActivationDateReading) {
    throw new Error(
      `Não foi possível migrar o inversor ${unexpectedActivationDateReading.inverter_id}: há leitura diferente de Dia 1 na data de ativação.`
    );
  }

  const affected = db.prepare(`
    SELECT i.id AS inverter_id, p.activation_date
    FROM inverters i
    JOIN plants p ON p.id = i.plant_id
    JOIN readings r ON r.inverter_id = i.id
    WHERE r.stage = 'Dia 1' AND r.reading_date = p.activation_date
  `).all() as AffectedInverter[];

  const otherReadingOnActivationDate = db.prepare(`
    SELECT 1
    FROM readings
    WHERE inverter_id = ? AND reading_date = ? AND stage <> 'Dia 1'
    LIMIT 1
  `);
  const conflictingDailyStages = db.prepare(`
    SELECT 1 FROM readings
    WHERE inverter_id = ? AND stage IN ('Dia 1', 'Dia 2')
    GROUP BY inverter_id
    HAVING COUNT(DISTINCT stage) = 2
    LIMIT 1
  `);
  const deleteInvalidDayOne = db.prepare(`
    DELETE FROM readings
    WHERE inverter_id = ? AND stage = 'Dia 1' AND reading_date = ?
  `);
  const shiftStage = db.prepare(`
    UPDATE readings SET stage = ? WHERE inverter_id = ? AND stage = ?
  `);

  for (const inverter of affected) {
    if (otherReadingOnActivationDate.get(inverter.inverter_id, inverter.activation_date)) {
      throw new Error(
        `Não foi possível migrar o inversor ${inverter.inverter_id}: há leituras adicionais na data de ativação.`
      );
    }

    deleteInvalidDayOne.run(inverter.inverter_id, inverter.activation_date);
    if (conflictingDailyStages.get(inverter.inverter_id)) {
      throw new Error(
        `Não foi possível migrar o inversor ${inverter.inverter_id}: a mudança das etapas criaria uma leitura Dia 1 duplicada.`
      );
    }

    for (let day = 2; day <= 7; day += 1) {
      shiftStage.run(`Dia ${day - 1}`, inverter.inverter_id, `Dia ${day}`);
    }
  }
}
