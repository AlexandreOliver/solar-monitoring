import React, { useEffect, useState } from 'react';
import { Search, Wrench, X } from 'lucide-react';
import { FollowupActionType, FollowupActionResult, FollowupDetail, FollowupStatus, FollowupSummary, OverallStatus } from '../types';

const actionTypeLabels: Record<FollowupActionType, string> = {
  cleaning: 'Limpeza',
  inspection: 'Inspeção técnica',
  diagnosis: 'Diagnóstico',
  customer_contact: 'Contato com cliente',
  configuration: 'Ajuste de configuração',
  repair: 'Reparo ou substituição',
  other: 'Outra'
};

const actionResultLabels: Record<FollowupActionResult, string> = {
  resolved: 'Resolvido',
  monitoring: 'Em acompanhamento',
  not_resolved: 'Não resolvido'
};

const statusLabels: Record<FollowupStatus, string> = {
  open: 'Aberto',
  monitoring: 'Em acompanhamento',
  resolved: 'Resolvido'
};

function situationLabel(status: OverallStatus): string {
  if (status === 'Verificar Usina') return 'Crítico';
  if (status === 'Acompanhar') return 'Atenção';
  return status;
}

function formatDate(value: string | null): string {
  if (!value) return '—';
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('pt-BR', { timeZone: 'UTC' });
}

export const FollowupsTab: React.FC = () => {
  const [items, setItems] = useState<FollowupSummary[]>([]);
  const [detail, setDetail] = useState<FollowupDetail | null>(null);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('open');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionDate, setActionDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [actionType, setActionType] = useState<FollowupActionType>('inspection');
  const [actionDescription, setActionDescription] = useState('');
  const [actionResult, setActionResult] = useState<FollowupActionResult>('monitoring');
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (query.trim()) params.set('q', query.trim());
      if (statusFilter !== 'ALL') params.set('status', statusFilter);
      const response = await fetch(`/api/followups?${params.toString()}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao buscar acompanhamentos');
      setItems(data);
      if (detail && !data.some((item: FollowupSummary) => item.id === detail.id)) setDetail(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar acompanhamentos');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    const timeoutId = window.setTimeout(load, 200);
    return () => window.clearTimeout(timeoutId);
  }, [query, statusFilter]);

  async function openDetail(id: number) {
    setError(null);
    try {
      const response = await fetch(`/api/followups/${id}`);
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao buscar acompanhamento');
      setDetail(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao buscar acompanhamento');
    }
  }

  async function submitAction(event: React.FormEvent) {
    event.preventDefault();
    if (!detail) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/followups/${detail.id}/actions`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action_date: actionDate,
          action_type: actionType,
          description: actionDescription,
          result: actionResult
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao registrar ação');
      setActionDescription('');
      await openDetail(detail.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao registrar ação');
    } finally {
      setSaving(false);
    }
  }

  async function startNextCycle() {
    if (!detail) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch('/api/reading-cycles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          inverter_id: detail.inverter_id,
          started_at: new Date().toISOString().slice(0, 10),
          cycle_type: 'followup',
          source_followup_id: detail.id
        })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao iniciar próximo ciclo');
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao iniciar próximo ciclo');
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: 'open' | 'monitoring' | 'resolved') {
    if (!detail) return;
    setSaving(true);
    setError(null);
    try {
      const response = await fetch(`/api/followups/${detail.id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, final_observation: detail.final_observation })
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Erro ao atualizar acompanhamento');
      await openDetail(detail.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar acompanhamento');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <header>
        <h2 className="text-lg font-bold text-slate-900">Acompanhamentos</h2>
        <p className="mt-1 text-sm text-slate-600">Casos de inversores em Atenção ou Alerta Crítico e ações realizadas pela equipe.</p>
      </header>

      {error && <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</div>}

      <div className="grid gap-5 lg:grid-cols-[minmax(320px,420px)_1fr]">
        <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
          <div className="border-b border-slate-200 p-4">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cliente, planta, inversor ou SN"
                className="w-full rounded-lg border border-slate-300 py-2 pl-9 pr-9 text-sm"
              />
              {query && <button type="button" onClick={() => setQuery('')} className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-slate-400"><X className="h-4 w-4" /></button>}
            </div>
            <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="mt-3 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm">
              <option value="open">Abertos</option>
              <option value="monitoring">Em acompanhamento</option>
              <option value="resolved">Resolvidos</option>
              <option value="ALL">Todos</option>
            </select>
          </div>

          {loading ? (
            <p className="p-6 text-sm text-slate-500">Carregando acompanhamentos...</p>
          ) : items.length ? (
            <div className="divide-y divide-slate-100">
              {items.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => openDetail(item.id)}
                  className={`w-full p-4 text-left hover:bg-slate-50 ${detail?.id === item.id ? 'bg-sky-50' : ''}`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-slate-900">{item.manufacturer} {item.inverter_model}</p>
                      <p className="text-xs text-slate-500">{item.client_name} · {item.plant_name}</p>
                      <p className="mt-1 text-xs text-slate-500">SN: {item.serial_number || 'não informado'}</p>
                    </div>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${item.situation === 'Verificar Usina' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
                      {situationLabel(item.situation)}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-slate-500">{statusLabels[item.status]} · {item.action_count} ação(ões)</p>
                </button>
              ))}
            </div>
          ) : (
            <p className="p-6 text-sm text-slate-500">Nenhum acompanhamento encontrado.</p>
          )}
        </section>

        <section className="min-h-96 rounded-xl border border-slate-200 bg-white shadow-sm">
          {!detail ? (
            <div className="flex min-h-96 items-center justify-center p-8 text-center text-sm text-slate-500">
              Selecione um acompanhamento para registrar ações e consultar o histórico.
            </div>
          ) : (
            <div className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
                <div>
                  <h3 className="font-bold text-slate-900">{detail.manufacturer} {detail.inverter_model}</h3>
                  <p className="text-sm text-slate-500">{detail.client_name} · {detail.plant_name}</p>
                  <p className="mt-1 text-xs text-slate-500">SN: {detail.serial_number || 'não informado'} · {detail.dc_capacity_kwp.toFixed(2)} kWp</p>
                </div>
                <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${detail.situation === 'Verificar Usina' ? 'bg-rose-100 text-rose-800' : 'bg-amber-100 text-amber-800'}`}>
                  {situationLabel(detail.situation)}
                </span>
              </div>

              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                <div>
                  <h4 className="text-sm font-semibold text-slate-800">Leituras recentes</h4>
                  <div className="mt-2 max-h-56 divide-y divide-slate-100 overflow-y-auto rounded-lg border border-slate-200">
                    {detail.readings.length ? detail.readings.map((reading) => (
                      <div key={reading.id} className="p-3 text-sm">
                        <div className="flex justify-between gap-3"><span className="font-medium">{reading.stage}</span><span>{formatDate(reading.reading_date)}</span></div>
                        <p className="mt-1 text-xs text-slate-500">Real {reading.actual_kwh.toFixed(1)} kWh · Esperado {reading.expected_kwh.toFixed(1)} kWh</p>
                        {reading.observations && <p className="mt-1 text-xs text-slate-600">{reading.observations}</p>}
                      </div>
                    )) : <p className="p-3 text-sm text-slate-500">Sem leituras registradas.</p>}
                  </div>
                </div>

                <div>
                  <h4 className="text-sm font-semibold text-slate-800">Nova ação</h4>
                  <form onSubmit={submitAction} className="mt-2 space-y-2">
                    <input type="date" value={actionDate} onChange={(event) => setActionDate(event.target.value)} required className="w-full rounded border border-slate-300 px-3 py-2 text-sm" />
                    <select value={actionType} onChange={(event) => setActionType(event.target.value as FollowupActionType)} className="w-full rounded border border-slate-300 px-3 py-2 text-sm">
                      {(Object.keys(actionTypeLabels) as FollowupActionType[]).map((type) => <option key={type} value={type}>{actionTypeLabels[type]}</option>)}
                    </select>
                    <textarea value={actionDescription} onChange={(event) => setActionDescription(event.target.value)} required rows={3} placeholder="Descreva a ação realizada" className="w-full rounded border border-slate-300 px-3 py-2 text-sm" />
                    <select value={actionResult} onChange={(event) => setActionResult(event.target.value as FollowupActionResult)} className="w-full rounded border border-slate-300 px-3 py-2 text-sm">
                      {(Object.keys(actionResultLabels) as FollowupActionResult[]).map((result) => <option key={result} value={result}>{actionResultLabels[result]}</option>)}
                    </select>
                    <button disabled={saving} className="inline-flex items-center gap-2 rounded bg-sky-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"><Wrench className="h-4 w-4" />Registrar ação</button>
                  </form>
                </div>
              </div>

              <div className="mt-5 border-t border-slate-200 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <h4 className="text-sm font-semibold text-slate-800">Histórico de ações</h4>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" disabled={saving} onClick={startNextCycle} className="rounded border border-sky-300 px-3 py-1.5 text-xs font-semibold text-sky-800">Iniciar próximo ciclo</button>
                    {detail.status !== 'resolved' ? (
                      <button type="button" disabled={saving} onClick={() => changeStatus('resolved')} className="rounded border border-emerald-300 px-3 py-1.5 text-xs font-semibold text-emerald-800">Marcar resolvido</button>
                    ) : (
                      <button type="button" disabled={saving} onClick={() => changeStatus('open')} className="rounded border border-sky-300 px-3 py-1.5 text-xs font-semibold text-sky-800">Reabrir caso</button>
                    )}
                  </div>
                </div>
                <div className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {detail.actions.length ? detail.actions.map((action) => (
                    <div key={action.id} className="p-3 text-sm">
                      <div className="flex justify-between gap-3"><span className="font-medium">{actionTypeLabels[action.action_type]}</span><span className="text-xs text-slate-500">{formatDate(action.action_date)}</span></div>
                      <p className="mt-1 text-slate-600">{action.description}</p>
                      <p className="mt-1 text-xs text-slate-500">Resultado: {actionResultLabels[action.result]}</p>
                    </div>
                  )) : <p className="p-3 text-sm text-slate-500">Nenhuma ação registrada.</p>}
                </div>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
