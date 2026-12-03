import React from 'react';
import { AlertTriangle, CheckCircle2, Clock, Sun, Users } from 'lucide-react';
import { ClientSummary, Reading } from '../types';

interface Props {
  clients: ClientSummary[];
  readings: Reading[];
  onSelectClientFilter: (clientId: number) => void;
}

function formatPct(val: number | null): string {
  if (val === null || Number.isNaN(val)) return '—';
  return `${(val * 100).toFixed(1)}%`;
}

function efficiencyBadgeClass(val: number | null): string {
  if (val === null) return 'text-slate-400';
  if (val >= 0.85) return 'text-emerald-700 font-semibold';
  if (val >= 0.70) return 'text-amber-700 font-semibold';
  return 'text-rose-700 font-bold';
}

function statusPillClass(status: ClientSummary['overall_status']): string {
  switch (status) {
    case 'Verificar Usina':
      return 'bg-rose-100 text-rose-800 border-rose-200';
    case 'Acompanhar':
      return 'bg-amber-100 text-amber-800 border-amber-200';
    case 'Normal':
      return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    default:
      return 'bg-slate-100 text-slate-600 border-slate-200';
  }
}

export const DashboardTab: React.FC<Props> = ({ clients, readings, onSelectClientFilter }) => {
  const criticalCount = readings.filter((r) => r.status === 'Alerta Crítico').length;
  const warningCount = readings.filter((r) => r.status === 'Atenção').length;
  const okCount = readings.filter((r) => r.status === 'OK').length;

  const clientsNeedingAttention = clients.filter(
    (c) => c.overall_status === 'Verificar Usina' || c.overall_status === 'Acompanhar'
  ).length;

  const pendingReviewsCount = clients.reduce((acc, c) => {
    let p = 0;
    if (c.status_6_months === 'Pendente Hoje') p += 1;
    if (c.status_1_year === 'Pendente Hoje') p += 1;
    return acc + p;
  }, 0);

  const totalReadings = readings.length || 1;
  const statusBars = [
    { label: 'OK (>= 85%)', count: okCount, pct: (okCount / totalReadings) * 100, color: 'bg-emerald-500' },
    { label: 'Atenção (70–84%)', count: warningCount, pct: (warningCount / totalReadings) * 100, color: 'bg-amber-500' },
    { label: 'Alerta Crítico (< 70%)', count: criticalCount, pct: (criticalCount / totalReadings) * 100, color: 'bg-rose-600' }
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Clientes Ativos</span>
            <Users className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{clients.length}</p>
          <p className="text-xs text-slate-500 mt-1">Usinas cadastradas</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Clientes em Alerta</span>
            <Sun className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{clientsNeedingAttention}</p>
          <p className="text-xs text-slate-500 mt-1">Exigem acompanhamento</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Alertas Críticos</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">{criticalCount}</p>
          <p className="text-xs text-slate-500 mt-1">Eficiência abaixo de 70%</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Em Atenção</span>
            <CheckCircle2 className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">{warningCount}</p>
          <p className="text-xs text-slate-500 mt-1">Eficiência entre 70% e 84,9%</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Revisões Pendentes</span>
            <Clock className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{pendingReviewsCount}</p>
          <p className="text-xs text-slate-500 mt-1">Marcos 6 meses / 1 ano</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
            <div>
              <h2 className="text-base font-bold text-slate-900">Desempenho Individual por Cliente</h2>
              <p className="text-xs text-slate-500">
                Cada marco é avaliado separadamente por usina (sem somar kWh de clientes diferentes)
              </p>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                <tr>
                  <th className="px-4 py-3">Cliente</th>
                  <th className="px-3 py-3 text-right">Potência</th>
                  <th className="px-3 py-3 text-center">Média Dias 1–7</th>
                  <th className="px-3 py-3 text-center">6 Meses</th>
                  <th className="px-3 py-3 text-center">1 Ano</th>
                  <th className="px-4 py-3 text-center">Situação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {clients.map((client) => (
                  <tr
                    key={client.id}
                    onClick={() => onSelectClientFilter(client.id)}
                    className="hover:bg-sky-50/60 cursor-pointer transition-colors"
                    title="Clique para filtrar as leituras deste cliente"
                  >
                    <td className="px-4 py-3 font-medium text-slate-900">{client.name}</td>
                    <td className="px-3 py-3 text-right text-slate-600">{client.capacity_kwp.toFixed(2)} kWp</td>
                    <td className={`px-3 py-3 text-center ${efficiencyBadgeClass(client.avg_days_1_to_7)}`}>
                      {formatPct(client.avg_days_1_to_7)}
                    </td>
                    <td className={`px-3 py-3 text-center ${efficiencyBadgeClass(client.eff_6_months)}`}>
                      {formatPct(client.eff_6_months)}
                    </td>
                    <td className={`px-3 py-3 text-center ${efficiencyBadgeClass(client.eff_1_year)}`}>
                      {formatPct(client.eff_1_year)}
                    </td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${statusPillClass(
                          client.overall_status
                        )}`}
                      >
                        {client.overall_status}
                      </span>
                    </td>
                  </tr>
                ))}
                {clients.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-slate-500">
                      Nenhum cliente cadastrado ainda.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 shadow-sm p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900">Saúde das Leituras Registradas</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Distribuição dos {readings.length} registros lançados no sistema
            </p>

            <div className="mt-6 space-y-4">
              {statusBars.map((bar) => (
                <div key={bar.label}>
                  <div className="flex justify-between text-xs font-medium mb-1">
                    <span className="text-slate-700">{bar.label}</span>
                    <span className="text-slate-900 font-semibold">
                      {bar.count} ({bar.pct.toFixed(0)}%)
                    </span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                    <div
                      className={`${bar.color} h-3 rounded-full transition-all duration-300`}
                      style={{ width: `${Math.min(100, bar.pct)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
            Dica: clique em qualquer cliente na tabela ao lado para inspecionar suas leituras individuais.
          </div>
        </div>
      </div>
    </div>
  );
};
