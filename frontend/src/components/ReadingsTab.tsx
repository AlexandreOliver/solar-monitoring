import React, { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2, Filter, X } from 'lucide-react';
import { ClientSummary, Reading, ReadingCycle, STAGES, Stage } from '../types';

function dateOffsetFromToday(days: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function dateAfter(value: string): string {
  const date = new Date(`${value}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + 1);
  return date.toISOString().slice(0, 10);
}

interface Props {
  clients: ClientSummary[];
  readings: Reading[];
  selectedClientFilter: string;
  onChangeClientFilter: (val: string) => void;
  onCreateReading: (payload: {
    inverter_id: number;
    reading_date: string;
    stage?: Stage;
    actual_kwh: number;
    observations: string;
    cycle_id?: number;
    cycle_day?: number;
    cycle_step?: number;
  }) => Promise<void>;
  onUpdateReading: (id: number, payload: {
    reading_date: string;
    stage: Stage;
    actual_kwh: number;
    observations: string;
  }) => Promise<void>;
  onDeleteReading: (id: number) => Promise<void>;
}

type ReadingEntryStage = 'daily' | '6 Meses' | '1 Ano';

export const ReadingsTab: React.FC<Props> = ({
  clients,
  readings,
  selectedClientFilter,
  onChangeClientFilter,
  onCreateReading,
  onUpdateReading,
  onDeleteReading
}) => {
  const activeInverters = useMemo(
    () =>
      clients.flatMap((client) =>
        client.plants.flatMap((plant) =>
          plant.inverters
            .filter((inverter) => inverter.status === 'active')
            .map((inverter) => ({
              ...inverter,
              client_id: client.id,
              client_name: client.name,
              plant_name: plant.name,
              activation_date: plant.activation_date
            }))
        )
      ),
    [clients]
  );
  const [inverterId, setInverterId] = useState('');
  const [readingDate, setReadingDate] = useState<string>(() => dateOffsetFromToday(-1));
  const [entryStage, setEntryStage] = useState<ReadingEntryStage>('daily');
  const [actualKwh, setActualKwh] = useState<string>('');
  const [observations, setObservations] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [cycles, setCycles] = useState<ReadingCycle[]>([]);
  const [selectedCycleId, setSelectedCycleId] = useState('');
  const [startingCycle, setStartingCycle] = useState(false);
  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [editingReadingId, setEditingReadingId] = useState<number | null>(null);
  const [editReadingDate, setEditReadingDate] = useState('');
  const [editStage, setEditStage] = useState<Stage>('Dia 1');
  const [editActualKwh, setEditActualKwh] = useState('');
  const [editObservations, setEditObservations] = useState('');

  useEffect(() => {
    if (!activeInverters.some((inverter) => String(inverter.id) === inverterId)) {
      setInverterId(activeInverters[0] ? String(activeInverters[0].id) : '');
    }
  }, [activeInverters, inverterId]);

  useEffect(() => {
    if (!inverterId) {
      setCycles([]);
      setSelectedCycleId('');
      return;
    }

    fetch(`/api/reading-cycles?inverterId=${encodeURIComponent(inverterId)}&status=open`)
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Erro ao buscar ciclos');
        setCycles(data);
        setSelectedCycleId((current) =>
          data.some((cycle: ReadingCycle) =>
            cycle.schedule_type === 'daily' && String(cycle.id) === current
          )
            ? current
            : data.find((cycle: ReadingCycle) => cycle.schedule_type === 'daily')
              ? String(data.find((cycle: ReadingCycle) => cycle.schedule_type === 'daily').id)
              : ''
        );
      })
      .catch((error) => setErrorMsg(error instanceof Error ? error.message : 'Erro ao buscar ciclos'));
  }, [inverterId]);
  const dailyCycles = cycles.filter((cycle) => cycle.schedule_type === 'daily');
  const semiannualCycle = cycles.find((cycle) => cycle.schedule_type === 'semiannual');
  const availableSemiannualStages = useMemo(
    () =>
      (['6 Meses', '1 Ano'] as const).filter((_, index) =>
        semiannualCycle &&
        semiannualCycle.status === 'open' &&
        !readings.some((reading) =>
          reading.inverter_id === Number(inverterId) &&
          reading.cycle_id === semiannualCycle.id &&
          reading.cycle_step === index + 1
        )
      ),
    [inverterId, readings, semiannualCycle]
  );
  useEffect(() => {
    if (
      entryStage !== 'daily' &&
      !availableSemiannualStages.includes(entryStage) &&
      availableSemiannualStages.length
    ) {
      setEntryStage(availableSemiannualStages[0]);
    } else if (entryStage !== 'daily' && !availableSemiannualStages.length) {
      setEntryStage('daily');
    }
  }, [availableSemiannualStages, entryStage]);
  const selectedInverter = activeInverters.find((inverter) => String(inverter.id) === inverterId);
  const plantMinimumReadingDate = selectedInverter?.activation_date
    ? dateAfter(selectedInverter.activation_date)
    : undefined;
  const selectedCycle = cycles.find(
    (cycle) =>
      String(cycle.id) === selectedCycleId &&
      cycle.inverter_id === Number(inverterId) &&
      cycle.schedule_type === 'daily'
  );
  const today = dateOffsetFromToday(0);
  const yesterday = dateOffsetFromToday(-1);
  const isDailyStage = entryStage === 'daily';
  const cycleMinimumReadingDate = selectedCycle
    ? dateOffsetFromTodayFrom(selectedCycle.started_at, selectedCycle.interval_value)
    : undefined;
  const cycleMaximumReadingDate = selectedCycle
    ? dateOffsetFromTodayFrom(
        selectedCycle.started_at,
        selectedCycle.interval_value * selectedCycle.reading_count
      )
    : undefined;
  const minimumReadingDate = isDailyStage
    ? [plantMinimumReadingDate, cycleMinimumReadingDate]
        .filter((date): date is string => Boolean(date))
        .sort()
        .pop()
    : plantMinimumReadingDate;
  const maximumReadingDate = isDailyStage
    ? [yesterday, cycleMaximumReadingDate].filter(Boolean).sort()[0]
    : undefined;
  const hasCompletedDayAvailable =
    !isDailyStage ||
    Boolean(
      selectedCycle &&
        minimumReadingDate &&
        maximumReadingDate &&
        minimumReadingDate <= maximumReadingDate
    );
  const hasAvailableMilestone =
    isDailyStage || availableSemiannualStages.includes(entryStage);

  useEffect(() => {
    let adjustedDate = readingDate;
    if (minimumReadingDate && adjustedDate < minimumReadingDate) {
      adjustedDate = minimumReadingDate;
    }
    if (maximumReadingDate && adjustedDate > maximumReadingDate) {
      adjustedDate = maximumReadingDate;
    }
    if (adjustedDate !== readingDate) {
      setReadingDate(adjustedDate);
    }
  }, [isDailyStage, maximumReadingDate, minimumReadingDate, readingDate]);

  const expectedKwh = selectedInverter
    ? isDailyStage
      ? selectedInverter.estimated_kwh_daily
      : entryStage === '6 Meses'
      ? selectedInverter.estimated_kwh_6_months
      : selectedInverter.estimated_kwh_1_year
    : null;
  const previewEfficiency =
    expectedKwh !== null && actualKwh !== ''
      ? ((Number(actualKwh) / expectedKwh) * 100).toFixed(1)
      : null;

  function handleEntryStageChange(value: string) {
    const nextStage = value as ReadingEntryStage;
    if ((entryStage === 'daily') !== (nextStage === 'daily')) {
      setReadingDate(nextStage === 'daily' ? yesterday : today);
    }
    setEntryStage(nextStage);
  }

  function dateOffsetFromTodayFrom(value: string, days: number): string {
    const date = new Date(`${value}T00:00:00.000Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  async function handleStartCycle() {
    if (!inverterId) return;
    setStartingCycle(true);
    setErrorMsg(null);
    try {
      const response = await fetch('/api/reading-cycles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inverter_id: Number(inverterId),
          started_at: today,
          cycle_type: 'followup'
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao iniciar ciclo');
      setSelectedCycleId(String(data.id));
      setCycles((current) => [...current, data]);
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Erro ao iniciar ciclo');
    } finally {
      setStartingCycle(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!inverterId) {
      setErrorMsg('Não há inversores ativos para registrar leituras.');
      return;
    }
    if (isDailyStage && readingDate >= today) {
      setErrorMsg('Leituras diárias só podem ser registradas para um dia anterior a hoje.');
      return;
    }
    if (!hasCompletedDayAvailable) {
      setErrorMsg('Ainda não há um dia completo após a ativação para registrar.');
      return;
    }
    if (!hasAvailableMilestone) {
      setErrorMsg('Não há leituras pendentes no ciclo semestral deste inversor.');
      return;
    }
    if (isDailyStage && !selectedCycleId) {
      setErrorMsg('Inicie ou selecione um ciclo de leitura antes de registrar.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateReading({
        inverter_id: Number(inverterId),
        reading_date: readingDate,
        ...(!isDailyStage ? { stage: entryStage } : {}),
        actual_kwh: Number(actualKwh),
        observations,
        ...(isDailyStage ? { cycle_id: Number(selectedCycleId) } : {})
      });
      setActualKwh('');
      setObservations('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar leitura');
    } finally {
      setSubmitting(false);
    }
  }

  function startEditing(reading: Reading) {
    setEditingReadingId(reading.id);
    setEditReadingDate(reading.reading_date);
    setEditStage(reading.stage);
    setEditActualKwh(String(reading.actual_kwh));
    setEditObservations(reading.observations);
    setErrorMsg(null);
  }

  async function handleUpdateSubmit(event: React.FormEvent, readingId: number) {
    event.preventDefault();
    setErrorMsg(null);
    try {
      await onUpdateReading(readingId, {
        reading_date: editReadingDate,
        stage: editStage,
        actual_kwh: Number(editActualKwh),
        observations: editObservations
      });
      setEditingReadingId(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao atualizar leitura.');
    }
  }

  const filteredReadings = readings.filter((reading) => {
    if (selectedClientFilter !== 'ALL' && String(reading.client_id) !== selectedClientFilter) return false;
    if (stageFilter !== 'ALL' && reading.stage !== stageFilter) return false;
    if (statusFilter !== 'ALL' && reading.status !== statusFilter) return false;
    return true;
  });

  function badgeClass(status: Reading['status']) {
    if (status === 'OK') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (status === 'Atenção') return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-rose-100 text-rose-800 border-rose-200';
  }

  function minimumDateForPlant(plantId: number): string | undefined {
    const activationDate = clients
      .flatMap((client) => client.plants)
      .find((plant) => plant.id === plantId)?.activation_date;
    return activationDate ? dateAfter(activationDate) : undefined;
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">Nova Leitura de Geração</h2>
            <p className="text-xs text-slate-500">
              A leitura diária deve representar um dia completo anterior a hoje. A expectativa considera a potência individual.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {expectedKwh !== null && (
              <div className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800">
                Esperado: <span className="text-sky-800">{expectedKwh.toFixed(1)} kWh</span>
              </div>
            )}
            {previewEfficiency !== null && (
              <div className="text-xs font-semibold px-3 py-1.5 rounded-lg bg-slate-100 text-slate-800">
                Eficiência estimada: <span className="text-sky-800">{previewEfficiency}%</span>
              </div>
            )}
          </div>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inversor ativo</label>
            <select
              value={inverterId}
              onChange={(event) => setInverterId(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              required
              disabled={activeInverters.length === 0}
            >
              <option value="" disabled>
                Selecione...
              </option>
              {activeInverters.map((inverter) => (
                <option key={inverter.id} value={inverter.id}>
                  {inverter.client_name} / {inverter.plant_name} — {inverter.manufacturer} {inverter.model}
                  {inverter.serial_number ? ` (SN ${inverter.serial_number})` : ''}
                </option>
              ))}
            </select>
          </div>

          {isDailyStage && (
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Ciclo de leitura</label>
              <div className="flex gap-2">
                <select
                  value={selectedCycleId}
                  onChange={(event) => setSelectedCycleId(event.target.value)}
                  className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="" disabled>Selecione um ciclo...</option>
                  {dailyCycles.map((cycle) => (
                    <option key={cycle.id} value={cycle.id}>
                      Ciclo {cycle.cycle_number} · {cycle.recorded_readings}/{cycle.reading_count} leituras
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={startingCycle || !inverterId}
                  onClick={handleStartCycle}
                  className="rounded-lg border border-sky-300 px-2.5 text-xs font-semibold text-sky-800 disabled:opacity-50"
                >
                  Novo ciclo
                </button>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {isDailyStage ? 'Data da geração' : 'Data da leitura'}
            </label>
            <input
              type="date"
              value={readingDate}
              min={minimumReadingDate}
              max={maximumReadingDate}
              onChange={(event) => setReadingDate(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
            {isDailyStage && !hasCompletedDayAvailable && (
              <p className="mt-1 text-xs text-amber-700">
                Selecione um ciclo com uma data completa dentro dos sete dias para registrar.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de leitura</label>
            <select
              value={entryStage}
              onChange={(event) => handleEntryStageChange(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              <option value="daily">Leitura diária (dia automático pelo ciclo)</option>
              {availableSemiannualStages.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
            {!isDailyStage && !hasAvailableMilestone && (
              <p className="mt-1 text-xs text-amber-700">
                Não há leituras semestrais pendentes para este inversor.
              </p>
            )}
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Real (kWh)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Ex: 24.5"
              value={actualKwh}
              onChange={(event) => setActualKwh(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observações</label>
            <input
              type="text"
              placeholder="Ex: Chuva, sombreamento, limpeza necessária, inversor offline..."
              value={observations}
              onChange={(event) => setObservations(event.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={
              submitting ||
              activeInverters.length === 0 ||
              !hasCompletedDayAvailable ||
              !hasAvailableMilestone
            }
            className="inline-flex items-center justify-center gap-2 bg-sky-800 hover:bg-sky-900 disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Salvando...' : 'Registrar Leitura'}
          </button>
        </div>
        {activeInverters.length === 0 && (
          <p className="text-sm text-amber-700">Cadastre e ative um inversor antes de registrar leituras.</p>
        )}
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Filter className="w-4 h-4 text-sky-700" />
            <span>Histórico de Leituras ({filteredReadings.length})</span>
          </div>

          <div className="flex flex-wrap gap-2">
            <select
              value={selectedClientFilter}
              onChange={(event) => onChangeClientFilter(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Todos os Clientes</option>
              {clients.map((client) => (
                <option key={client.id} value={String(client.id)}>
                  {client.name}
                </option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(event) => setStageFilter(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Todas as Etapas</option>
              {STAGES.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Todos os Status</option>
              <option value="OK">OK (&gt;= 85%)</option>
              <option value="Atenção">Atenção (70–84%)</option>
              <option value="Alerta Crítico">Alerta Crítico (&lt; 70%)</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Data</th>
                <th className="px-4 py-3">Cliente / Planta</th>
                <th className="px-4 py-3">Inversor / SN</th>
                <th className="px-3 py-3 text-center">Etapa</th>
                <th className="px-3 py-3 text-right">Esperado</th>
                <th className="px-3 py-3 text-right">Real</th>
                <th className="px-3 py-3 text-center">Eficiência</th>
                <th className="px-3 py-3 text-center">Status</th>
                <th className="px-4 py-3">Observações</th>
                <th className="px-3 py-3 text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredReadings.map((reading) => (
                <React.Fragment key={reading.id}>
                <tr className="hover:bg-slate-50">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700">{reading.reading_date}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{reading.client_name}</div>
                    <div className="text-xs text-slate-500">{reading.plant_name}</div>
                  </td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{reading.manufacturer} {reading.inverter_model}</div>
                    <div className="text-xs text-slate-500">SN: {reading.serial_number || '—'}</div>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-semibold">
                      {reading.cycle_number && reading.cycle_step
                        ? `Ciclo ${reading.cycle_number} · ${reading.stage}`
                        : reading.stage}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700">{reading.expected_kwh.toFixed(1)} kWh</td>
                  <td className="px-3 py-3 text-right font-medium text-slate-900">{reading.actual_kwh.toFixed(1)} kWh</td>
                  <td className="px-3 py-3 text-center font-bold text-slate-900">
                    {(reading.efficiency * 100).toFixed(1)}%
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass(reading.status)}`}>
                      {reading.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={reading.observations}>
                    {reading.observations || '—'}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => startEditing(reading)}
                      className="mr-1 p-1.5 text-sky-700 hover:text-sky-950 rounded transition-colors"
                      title="Editar leitura"
                      aria-label={`Editar leitura ${reading.stage}`}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteReading(reading.id).catch((err) => setErrorMsg(err.message))}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Excluir leitura"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
                {editingReadingId === reading.id && (
                  <tr>
                    <td colSpan={10} className="bg-sky-50 px-4 py-3">
                      <form onSubmit={(event) => handleUpdateSubmit(event, reading.id)} className="grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-5">
                        <label className="text-xs font-semibold text-slate-700">Data
                          <input type="date" value={editReadingDate} onChange={(event) => setEditReadingDate(event.target.value)} required min={minimumDateForPlant(reading.plant_id)} max={yesterday} className="mt-1 w-full rounded border border-slate-300 px-2 py-2 text-sm" />
                        </label>
                        <label className="text-xs font-semibold text-slate-700">Etapa
                          <select value={editStage} onChange={(event) => setEditStage(event.target.value as Stage)} className="mt-1 w-full rounded border border-slate-300 bg-white px-2 py-2 text-sm">
                            {STAGES.map((item) => <option key={item} value={item}>{item}</option>)}
                          </select>
                        </label>
                        <label className="text-xs font-semibold text-slate-700">Geração real (kWh)
                          <input type="number" step="0.1" min="0" value={editActualKwh} onChange={(event) => setEditActualKwh(event.target.value)} required className="mt-1 w-full rounded border border-slate-300 px-2 py-2 text-sm" />
                        </label>
                        <label className="text-xs font-semibold text-slate-700 lg:col-span-1">Observações
                          <input value={editObservations} onChange={(event) => setEditObservations(event.target.value)} className="mt-1 w-full rounded border border-slate-300 px-2 py-2 text-sm" />
                        </label>
                        <div className="flex gap-2">
                          <button className="rounded bg-sky-800 px-3 py-2 text-xs font-semibold text-white">Salvar</button>
                          <button type="button" onClick={() => setEditingReadingId(null)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-3 py-2 text-xs"><X className="h-3 w-3" />Cancelar</button>
                        </div>
                      </form>
                    </td>
                  </tr>
                )}
                </React.Fragment>
              ))}
              {filteredReadings.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-500">
                    Nenhuma leitura encontrada para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
