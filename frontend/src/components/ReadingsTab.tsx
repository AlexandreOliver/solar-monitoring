import React, { useState } from 'react';
import { Plus, Trash2, Filter } from 'lucide-react';
import { ClientSummary, Reading, STAGES, Stage } from '../types';

interface Props {
  clients: ClientSummary[];
  readings: Reading[];
  selectedClientFilter: string;
  onChangeClientFilter: (val: string) => void;
  onCreateReading: (payload: {
    client_id: number;
    reading_date: string;
    stage: Stage;
    actual_kwh: number;
    observations: string;
  }) => Promise<void>;
  onDeleteReading: (id: number) => Promise<void>;
}

export const ReadingsTab: React.FC<Props> = ({
  clients,
  readings,
  selectedClientFilter,
  onChangeClientFilter,
  onCreateReading,
  onDeleteReading
}) => {
  const [clientId, setClientId] = useState<string>(clients[0]?.id ? String(clients[0].id) : '');
  const [readingDate, setReadingDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [stage, setStage] = useState<Stage>('Dia 1');
  const [actualKwh, setActualKwh] = useState<string>('');
  const [observations, setObservations] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [stageFilter, setStageFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');

  const selectedClient = clients.find((client) => String(client.id) === clientId);
  const expectedKwh = selectedClient
    ? stage.startsWith('Dia ')
      ? selectedClient.estimated_kwh_daily
      : stage === '6 Meses'
      ? selectedClient.estimated_kwh_6_months
      : selectedClient.estimated_kwh_1_year
    : null;
  const previewEfficiency =
    expectedKwh !== null && actualKwh !== ''
      ? ((Number(actualKwh) / expectedKwh) * 100).toFixed(1)
      : null;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    if (!clientId) {
      setErrorMsg('Selecione um cliente.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateReading({
        client_id: Number(clientId),
        reading_date: readingDate,
        stage,
        actual_kwh: Number(actualKwh),
        observations
      });
      setActualKwh('');
      setObservations('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao salvar leitura');
    } finally {
      setSubmitting(false);
    }
  }

  const filteredReadings = readings.filter((r) => {
    if (selectedClientFilter !== 'ALL' && String(r.client_id) !== selectedClientFilter) return false;
    if (stageFilter !== 'ALL' && r.stage !== stageFilter) return false;
    if (statusFilter !== 'ALL' && r.status !== statusFilter) return false;
    return true;
  });

  function badgeClass(status: Reading['status']) {
    if (status === 'OK') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (status === 'Atenção') return 'bg-amber-100 text-amber-800 border-amber-200';
    return 'bg-rose-100 text-rose-800 border-rose-200';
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
              A geração esperada é calculada pela potência da usina e pela etapa selecionada.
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
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cliente</label>
            <select
              value={clientId || (clients[0]?.id ? String(clients[0].id) : '')}
              onChange={(e) => setClientId(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
              required
            >
              <option value="" disabled>
                Selecione...
              </option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.capacity_kwp} kWp)
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Data</label>
            <input
              type="date"
              value={readingDate}
              onChange={(e) => setReadingDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Etapa</label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value as Stage)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            >
              {STAGES.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Real (kWh)</label>
            <input
              type="number"
              step="0.1"
              min="0"
              placeholder="Ex: 24.5"
              value={actualKwh}
              onChange={(e) => setActualKwh(e.target.value)}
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
              onChange={(e) => setObservations(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || clients.length === 0}
            className="inline-flex items-center justify-center gap-2 bg-sky-800 hover:bg-sky-900 disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 rounded-lg transition-colors"
          >
            <Plus className="w-4 h-4" />
            {submitting ? 'Salvando...' : 'Registrar Leitura'}
          </button>
        </div>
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
              onChange={(e) => onChangeClientFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Todos os Clientes</option>
              {clients.map((c) => (
                <option key={c.id} value={String(c.id)}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={stageFilter}
              onChange={(e) => setStageFilter(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium bg-white"
            >
              <option value="ALL">Todas as Etapas</option>
              {STAGES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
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
                <th className="px-4 py-3">Cliente</th>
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
              {filteredReadings.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 whitespace-nowrap text-slate-700">{r.reading_date}</td>
                  <td className="px-4 py-3 font-medium text-slate-900">{r.client_name}</td>
                  <td className="px-3 py-3 text-center">
                    <span className="px-2 py-0.5 rounded bg-slate-100 text-slate-800 text-xs font-semibold">
                      {r.stage}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700">{r.expected_kwh.toFixed(1)} kWh</td>
                  <td className="px-3 py-3 text-right font-medium text-slate-900">{r.actual_kwh.toFixed(1)} kWh</td>
                  <td className="px-3 py-3 text-center font-bold text-slate-900">
                    {(r.efficiency * 100).toFixed(1)}%
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-semibold border ${badgeClass(
                        r.status
                      )}`}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-slate-600 max-w-xs truncate" title={r.observations}>
                    {r.observations || '—'}
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteReading(r.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Excluir leitura"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {filteredReadings.length === 0 && (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-slate-500">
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
