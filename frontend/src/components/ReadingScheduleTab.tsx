import React from 'react';
import { ReadingScheduleItem } from '../types';

interface Props {
  items: ReadingScheduleItem[];
}

const groups: Array<{
  status: ReadingScheduleItem['status'];
  title: string;
  badgeClass: string;
}> = [
  {
    status: 'overdue',
    title: 'Atrasadas',
    badgeClass: 'bg-rose-100 text-rose-800'
  },
  {
    status: 'today',
    title: 'Hoje',
    badgeClass: 'bg-amber-100 text-amber-800'
  },
  {
    status: 'tomorrow',
    title: 'Amanhã',
    badgeClass: 'bg-sky-100 text-sky-800'
  },
  {
    status: 'upcoming',
    title: 'Próximas',
    badgeClass: 'bg-slate-100 text-slate-700'
  }
];

function formatDate(value: string): string {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('pt-BR', {
    timeZone: 'UTC'
  });
}

function equipmentName(item: ReadingScheduleItem): string {
  return `${item.manufacturer} ${item.model}${item.serial_number ? ` (SN ${item.serial_number})` : ''}`;
}

export const ReadingScheduleTab: React.FC<Props> = ({ items }) => (
  <div className="space-y-5">
    <header>
      <h2 className="text-lg font-bold text-slate-900">Cronograma de Leituras</h2>
      <p className="mt-1 text-sm text-slate-600">
        A data para lançar uma leitura diária é o dia seguinte ao da geração, quando o dia já está completo.
      </p>
    </header>

    {items.length === 0 ? (
      <div className="rounded-xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
        Não há leituras pendentes para inversores ativos.
      </div>
    ) : (
      groups.map((group) => {
        const groupItems = items.filter((item) => item.status === group.status);
        if (!groupItems.length) return null;

        return (
          <section
            key={group.status}
            className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
              <h3 className="font-semibold text-slate-900">{group.title}</h3>
              <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${group.badgeClass}`}>
                {groupItems.length}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left text-sm">
                <thead className="bg-slate-50 text-xs uppercase text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Data para lançar</th>
                    <th className="px-4 py-3">Data da geração</th>
                    <th className="px-4 py-3">Etapa</th>
                    <th className="px-4 py-3">Cliente / Planta</th>
                    <th className="px-4 py-3">Inversor</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {groupItems.map((item) => (
                    <tr key={`${item.cycle_id}-${item.cycle_step}`}>
                      <td className="whitespace-nowrap px-4 py-3 font-medium text-slate-800">
                        {formatDate(item.due_date)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-slate-700">
                        {item.generation_date ? formatDate(item.generation_date) : '—'}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {item.cycle_number ? `Ciclo ${item.cycle_number} · ${item.stage}` : item.stage}
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        <div>{item.client_name}</div>
                        <div className="text-xs text-slate-500">{item.plant_name}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">{equipmentName(item)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        );
      })
    )}
  </div>
);
