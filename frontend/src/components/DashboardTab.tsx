import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Sun,
  Users
} from 'lucide-react';
import { ClientSummary, OverallStatus, PlantSummary, Reading } from '../types';

interface Props {
  clients: ClientSummary[];
  readings: Reading[];
  onSelectClientFilter: (clientId: number) => void;
}

function formatPct(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '—';
  return `${(value * 100).toFixed(1)}%`;
}

function efficiencyClass(value: number | null): string {
  if (value === null) return 'text-slate-400';
  if (value >= 0.85) return 'text-emerald-700 font-semibold';
  if (value >= 0.7) return 'text-amber-700 font-semibold';
  return 'text-rose-700 font-bold';
}

function statusPillClass(status: OverallStatus): string {
  if (status === 'Verificar Usina') return 'bg-rose-100 text-rose-800 border-rose-200';
  if (status === 'Acompanhar' || status === 'Aguardando Vistoria') {
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }
  if (status === 'Normal') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
  return 'bg-slate-100 text-slate-600 border-slate-200';
}

function statusLabel(status: OverallStatus): string {
  switch (status) {
    case 'Verificar Usina':
      return 'Crítico';
    case 'Acompanhar':
      return 'Atenção';
    case 'Aguardando Vistoria':
      return 'Vistoria';
    case 'Sem Leituras':
      return 'Sem leituras';
    case 'Sem Inversores':
      return 'Sem inversores';
    default:
      return status;
  }
}

function countInverterStatuses(plant: PlantSummary): Array<{ status: OverallStatus; count: number }> {
  const counts = new Map<OverallStatus, number>();
  for (const inverter of plant.inverters) {
    counts.set(inverter.overall_status, (counts.get(inverter.overall_status) ?? 0) + 1);
  }
  const priority: OverallStatus[] = [
    'Verificar Usina',
    'Acompanhar',
    'Normal',
    'Sem Leituras',
    'Aguardando Vistoria',
    'Planejado',
    'Desativado',
    'Sem Inversores'
  ];
  return Array.from(counts, ([status, count]) => ({ status, count })).sort(
    (left, right) => priority.indexOf(left.status) - priority.indexOf(right.status)
  );
}

export const DashboardTab: React.FC<Props> = ({ clients, readings, onSelectClientFilter }) => {
  const [expandedPlantIds, setExpandedPlantIds] = useState<Record<number, boolean>>({});
  const criticalCount = readings.filter((reading) => reading.status === 'Alerta Crítico').length;
  const warningCount = readings.filter((reading) => reading.status === 'Atenção').length;
  const okCount = readings.filter((reading) => reading.status === 'OK').length;
  const plants = clients.flatMap((client) =>
    client.plants.map((plant) => ({ ...plant, client_name: client.name, client_id: client.id }))
  );
  const inverters = plants.flatMap((plant) =>
    plant.inverters.map((inverter) => ({ ...inverter, plant_name: plant.name, client_name: plant.client_name, client_id: plant.client_id }))
  );
  const activeInverters = inverters.filter((inverter) => inverter.status === 'active').length;
  const clientsNeedingAttention = clients.filter(
    (client) => client.overall_status === 'Verificar Usina' || client.overall_status === 'Acompanhar'
  ).length;
  const pendingReviewsCount = inverters.reduce((count, inverter) => {
    if (inverter.status !== 'active') return count;
    return count + Number(inverter.status_6_months === 'Pendente Hoje') + Number(inverter.status_1_year === 'Pendente Hoje');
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
            <span>Clientes</span><Users className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{clients.length}</p>
          <p className="text-xs text-slate-500 mt-1">{plants.length} plantas cadastradas</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Inversores Ativos</span><Sun className="w-4 h-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-700">{activeInverters}</p>
          <p className="text-xs text-slate-500 mt-1">Leituras habilitadas</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Alertas Críticos</span><AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-rose-700">{criticalCount}</p>
          <p className="text-xs text-slate-500 mt-1">Leituras abaixo de 70%</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Em Atenção</span><CheckCircle2 className="w-4 h-4 text-amber-500" />
          </div>
          <p className="mt-2 text-2xl font-bold text-amber-600">{warningCount}</p>
          <p className="text-xs text-slate-500 mt-1">Leituras entre 70% e 84,9%</p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-sm">
          <div className="flex items-center justify-between text-slate-500 text-xs font-semibold uppercase">
            <span>Revisões Pendentes</span><Clock className="w-4 h-4 text-sky-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-slate-900">{pendingReviewsCount}</p>
          <p className="text-xs text-slate-500 mt-1">Marcos 6 meses / 1 ano</p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h2 className="text-base font-bold text-slate-900">Desempenho por Planta</h2>
            <p className="text-xs text-slate-500">
              Expanda uma planta para ver eficiência e alertas de cada inversor, sem misturar suas gerações.
            </p>
          </div>
          <div className="divide-y divide-slate-200">
            {clients.map((client) => (
              <section key={client.id} aria-label={`Plantas de ${client.name}`} className="p-4 sm:p-5">
                <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{client.name}</h3>
                  <span className="text-xs text-slate-500">
                    {client.plants.length} planta(s) · {client.plants.reduce(
                      (count, plant) => count + plant.inverters.length,
                      0
                    )} inversor(es)
                  </span>
                </div>

                {client.plants.length ? (
                  <div className="space-y-2">
                    {client.plants.map((plant) => {
                      const expanded = Boolean(expandedPlantIds[plant.id]);
                      const statusCounts = countInverterStatuses(plant);
                      return (
                        <article key={plant.id} className="overflow-hidden rounded-lg border border-slate-200">
                          <button
                            type="button"
                            aria-expanded={expanded}
                            aria-controls={`dashboard-plant-inverters-${plant.id}`}
                            onClick={() =>
                              setExpandedPlantIds((current) => ({
                                ...current,
                                [plant.id]: !current[plant.id]
                              }))
                            }
                            className="flex w-full flex-wrap items-center gap-3 p-3 text-left hover:bg-slate-50"
                          >
                            {expanded ? (
                              <ChevronDown className="h-4 w-4 shrink-0 text-slate-500" />
                            ) : (
                              <ChevronRight className="h-4 w-4 shrink-0 text-slate-500" />
                            )}
                            <span className="min-w-36 flex-1">
                              <span className="block font-medium text-slate-900">{plant.name}</span>
                              <span className="block text-xs text-slate-500">
                                {plant.total_capacity_kwp.toFixed(2)} kWp · {plant.inverters.length} inversor(es)
                              </span>
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusPillClass(plant.overall_status)}`}
                              title="Pior status entre os inversores desta planta"
                            >
                              {statusLabel(plant.overall_status)}
                            </span>
                            <span className="flex flex-wrap gap-1.5">
                              {statusCounts.map(({ status, count }) => (
                                <span
                                  key={status}
                                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-xs font-medium ${statusPillClass(status)}`}
                                  aria-label={`${count} inversor(es): ${statusLabel(status)}`}
                                >
                                  {count} {statusLabel(status)}
                                </span>
                              ))}
                              {!plant.inverters.length && (
                                <span className="text-xs text-slate-500">Nenhum inversor cadastrado</span>
                              )}
                            </span>
                          </button>

                          {expanded && (
                            <div id={`dashboard-plant-inverters-${plant.id}`} className="border-t border-slate-200">
                              {plant.inverters.length ? (
                                <div className="overflow-x-auto">
                                  <table className="w-full text-sm text-left">
                                    <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
                                      <tr>
                                        <th className="px-4 py-3">Inversor / SN</th>
                                        <th className="px-3 py-3 text-right">Potência</th>
                                        <th className="px-3 py-3 text-center">Média Dias 1–7</th>
                                        <th className="px-3 py-3 text-center">6 Meses</th>
                                        <th className="px-3 py-3 text-center">1 Ano</th>
                                        <th className="px-4 py-3 text-center">Situação</th>
                                      </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100">
                                      {plant.inverters.map((inverter) => (
                                        <tr
                                          key={inverter.id}
                                          onClick={() => onSelectClientFilter(client.id)}
                                          className="cursor-pointer transition-colors hover:bg-sky-50/60"
                                          title="Clique para filtrar as leituras deste cliente"
                                        >
                                          <td className="px-4 py-3">
                                            <div className="font-medium text-slate-900">
                                              {inverter.manufacturer} {inverter.model}
                                            </div>
                                            <div className="text-xs text-slate-500">
                                              SN: {inverter.serial_number || 'não informado'}
                                            </div>
                                          </td>
                                          <td className="px-3 py-3 text-right text-slate-600">
                                            {inverter.dc_capacity_kwp.toFixed(2)} kWp
                                          </td>
                                          <td className={`px-3 py-3 text-center ${efficiencyClass(inverter.avg_days_1_to_7)}`}>
                                            {formatPct(inverter.avg_days_1_to_7)}
                                          </td>
                                          <td className={`px-3 py-3 text-center ${efficiencyClass(inverter.eff_6_months)}`}>
                                            {formatPct(inverter.eff_6_months)}
                                          </td>
                                          <td className={`px-3 py-3 text-center ${efficiencyClass(inverter.eff_1_year)}`}>
                                            {formatPct(inverter.eff_1_year)}
                                          </td>
                                          <td className="px-4 py-3 text-center">
                                            <span className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold ${statusPillClass(inverter.overall_status)}`}>
                                              {inverter.overall_status}
                                            </span>
                                          </td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                </div>
                              ) : (
                                <p className="px-4 py-5 text-center text-sm text-slate-500">
                                  Esta planta ainda não possui inversores cadastrados.
                                </p>
                              )}
                            </div>
                          )}
                        </article>
                      );
                    })}
                  </div>
                ) : (
                  <p className="rounded-lg bg-slate-50 px-3 py-4 text-sm text-slate-500">
                    Este cliente ainda não possui plantas cadastradas.
                  </p>
                )}
              </section>
            ))}
            {!clients.length && (
              <p className="px-4 py-8 text-center text-slate-500">
                Nenhum cliente cadastrado ainda.
              </p>
            )}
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
                    <span className="text-slate-900 font-semibold">{bar.count} ({bar.pct.toFixed(0)}%)</span>
                  </div>
                  <div className="w-full bg-slate-100 rounded-full h-3 overflow-hidden">
                    <div className={`${bar.color} h-3 rounded-full transition-all duration-300`} style={{ width: `${Math.min(100, bar.pct)}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <p className="mt-5 text-xs text-slate-500">
              {clientsNeedingAttention} cliente(s) possuem ao menos uma planta em atenção ou alerta.
            </p>
          </div>
          <div className="mt-6 pt-4 border-t border-slate-100 text-xs text-slate-500">
            Expanda uma planta e clique em um inversor para inspecionar as leituras do cliente.
          </div>
        </div>
      </div>
    </div>
  );
};
