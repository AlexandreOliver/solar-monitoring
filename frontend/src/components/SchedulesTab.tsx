import React, { useState } from 'react';
import { Calendar, UserPlus, Trash2 } from 'lucide-react';
import { ClientSummary } from '../types';

interface Props {
  clients: ClientSummary[];
  onCreateClient: (payload: {
    name: string;
    sale_date: string;
    capacity_kwp: number;
    activation_date: string;
    inverter_model: string;
    notes: string;
  }) => Promise<void>;
  onDeleteClient: (id: number) => Promise<void>;
}

export const SchedulesTab: React.FC<Props> = ({ clients, onCreateClient, onDeleteClient }) => {
  const [name, setName] = useState('');
  const [saleDate, setSaleDate] = useState('');
  const [capacityKwp, setCapacityKwp] = useState('');
  const [activationDate, setActivationDate] = useState(new Date().toISOString().slice(0, 10));
  const [inverterModel, setInverterModel] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSubmitting(true);
    try {
      await onCreateClient({
        name,
        sale_date: saleDate,
        capacity_kwp: Number(capacityKwp),
        activation_date: activationDate,
        inverter_model: inverterModel,
        notes
      });
      setName('');
      setSaleDate('');
      setCapacityKwp('');
      setInverterModel('');
      setNotes('');
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cadastrar cliente');
    } finally {
      setSubmitting(false);
    }
  }

  function deadlinePill(status: ClientSummary['status_6_months']) {
    if (status === 'Concluído') return 'bg-emerald-100 text-emerald-800 border-emerald-200';
    if (status === 'Pendente Hoje') return 'bg-rose-100 text-rose-800 border-rose-200';
    return 'bg-amber-100 text-amber-800 border-amber-200';
  }

  return (
    <div className="space-y-6">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4"
      >
        <div>
          <h2 className="text-base font-bold text-slate-900">Cadastrar Nova Usina / Cliente</h2>
          <p className="text-xs text-slate-500">
            Ao informar a data de ativação, o sistema calcula automaticamente os marcos de 7 dias, 6 meses e 1 ano
          </p>
        </div>

        {errorMsg && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
            {errorMsg}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
          <div className="lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome do Cliente</label>
            <input
              type="text"
              placeholder="Ex: Empresa Sol Nascente"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Potência (kWp)</label>
            <input
              type="number"
              step="0.01"
              min="0.1"
              placeholder="Ex: 7.50"
              value={capacityKwp}
              onChange={(e) => setCapacityKwp(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Data da Venda</label>
            <input
              type="date"
              value={saleDate}
              onChange={(e) => setSaleDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Data de Ativação</label>
            <input
              type="date"
              value={activationDate}
              onChange={(e) => setActivationDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Inversor (opcional)</label>
            <input
              type="text"
              placeholder="Ex: Growatt 5500TL-S"
              value={inverterModel}
              onChange={(e) => setInverterModel(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
          <div className="flex-1">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Observações da Usina</label>
            <input
              type="text"
              placeholder="Ex: Telhado metálico, inversor no corredor..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center justify-center gap-2 bg-sky-800 hover:bg-sky-900 disabled:opacity-50 text-white font-semibold text-sm px-5 py-2.5 rounded-lg transition-colors"
          >
            <UserPlus className="w-4 h-4" />
            {submitting ? 'Cadastrando...' : 'Adicionar Cliente'}
          </button>
        </div>
      </form>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-sky-700" />
          <h2 className="text-base font-bold text-slate-900">Agenda & Checklist de Monitoramento</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-slate-100 text-slate-700 text-xs uppercase">
              <tr>
                <th className="px-4 py-3">Cliente</th>
                <th className="px-3 py-3 text-right">Potência</th>
                <th className="px-3 py-3 text-center">Venda</th>
                <th className="px-3 py-3 text-center">Ativação</th>
                <th className="px-3 py-3 text-center">Fim 7 Dias</th>
                <th className="px-3 py-3 text-center">6 Meses</th>
                <th className="px-3 py-3 text-center">1 Ano</th>
                <th className="px-3 py-3 text-center">Dias 1–7</th>
                <th className="px-3 py-3 text-center">Status 6M</th>
                <th className="px-3 py-3 text-center">Status 1A</th>
                <th className="px-3 py-3 text-center">Ação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {clients.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-900">{c.name}</div>
                    {c.inverter_model && <div className="text-xs text-slate-500">{c.inverter_model}</div>}
                  </td>
                  <td className="px-3 py-3 text-right text-slate-700">{c.capacity_kwp.toFixed(2)} kWp</td>
                  <td className="px-3 py-3 text-center text-slate-700">{c.sale_date || '—'}</td>
                  <td className="px-3 py-3 text-center text-slate-700">{c.activation_date}</td>
                  <td className="px-3 py-3 text-center text-slate-700">{c.end_7_days_date}</td>
                  <td className="px-3 py-3 text-center text-slate-700">{c.date_6_months}</td>
                  <td className="px-3 py-3 text-center text-slate-700">{c.date_1_year}</td>
                  <td className="px-3 py-3 text-center font-bold text-slate-900">
                    {c.days_completed_count} / 7
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${deadlinePill(
                        c.status_6_months
                      )}`}
                    >
                      {c.status_6_months}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <span
                      className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${deadlinePill(
                        c.status_1_year
                      )}`}
                    >
                      {c.status_1_year}
                    </span>
                  </td>
                  <td className="px-3 py-3 text-center">
                    <button
                      type="button"
                      onClick={() => onDeleteClient(c.id)}
                      className="p-1.5 text-slate-400 hover:text-rose-600 rounded transition-colors"
                      title="Excluir cliente e leituras"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {clients.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-4 py-8 text-center text-slate-500">
                    Nenhum cliente cadastrado.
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
