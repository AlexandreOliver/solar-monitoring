import React, { useState } from 'react';
import { Building2, Calendar, Cable, Trash2, UserPlus } from 'lucide-react';
import {
  ClientSummary,
  DocumentType,
  InverterStatus,
  InverterSummary,
  PlantSummary
} from '../types';

interface Props {
  clients: ClientSummary[];
  onCreateClient: (payload: {
    name: string;
    document_type: DocumentType;
    document_number: string;
  }) => Promise<void>;
  onCreatePlant: (payload: {
    client_id: number;
    name: string;
    sale_date: string;
  }) => Promise<void>;
  onActivatePlant: (id: number, activation_date: string) => Promise<void>;
  onCreateInverter: (payload: {
    plant_id: number;
    manufacturer: string;
    model: string;
    serial_number: string;
    dc_capacity_kwp: number;
    status: 'planned' | 'installed';
  }) => Promise<void>;
  onUpdateInverterStatus: (
    id: number,
    status: InverterStatus,
    serial_number?: string
  ) => Promise<void>;
  onDeleteClient: (id: number) => Promise<void>;
}

interface InverterActionsProps {
  inverter: InverterSummary;
  plantActivated: boolean;
  onUpdateStatus: (id: number, status: InverterStatus, serial_number?: string) => Promise<void>;
}

const InverterActions: React.FC<InverterActionsProps> = ({
  inverter,
  plantActivated,
  onUpdateStatus
}) => {
  const [serial, setSerial] = useState(inverter.serial_number || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function changeStatus(status: InverterStatus, serialNumber?: string) {
    setBusy(true);
    setError(null);
    try {
      await onUpdateStatus(inverter.id, status, serialNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar inversor.');
    } finally {
      setBusy(false);
    }
  }

  if (inverter.status === 'planned') {
    return (
      <div className="min-w-52 space-y-1">
        <div className="flex gap-1">
          <input
            type="text"
            value={serial}
            onChange={(event) => setSerial(event.target.value)}
            placeholder="SN do equipamento"
            aria-label={`Número de série para ${inverter.manufacturer} ${inverter.model}`}
            className="min-w-0 flex-1 rounded border border-slate-300 px-2 py-1 text-xs"
          />
          <button
            type="button"
            disabled={busy || !serial.trim()}
            onClick={() => changeStatus('installed', serial)}
            className="rounded bg-sky-800 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
          >
            Instalar
          </button>
        </div>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    );
  }

  if (inverter.status === 'installed' && plantActivated) {
    return (
      <div>
        <button
          type="button"
          disabled={busy}
          onClick={() => changeStatus('active')}
          className="rounded bg-emerald-700 px-2 py-1 text-xs font-semibold text-white disabled:opacity-50"
        >
          Ativar
        </button>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    );
  }

  if (inverter.status === 'active' || inverter.status === 'installed') {
    return (
      <div>
        <button
          type="button"
          disabled={busy}
          onClick={() => changeStatus('decommissioned')}
          className="rounded border border-rose-200 px-2 py-1 text-xs font-semibold text-rose-700 disabled:opacity-50"
        >
          Desativar
        </button>
        {error && <p className="text-xs text-rose-700">{error}</p>}
      </div>
    );
  }

  return <span className="text-xs text-slate-400">Histórico preservado</span>;
};

function statusClass(status: string): string {
  if (status === 'Normal' || status === 'active') return 'bg-emerald-100 text-emerald-800';
  if (status === 'Acompanhar' || status === 'Aguardando Vistoria' || status === 'installed') {
    return 'bg-amber-100 text-amber-800';
  }
  if (status === 'Verificar Usina') return 'bg-rose-100 text-rose-800';
  return 'bg-slate-100 text-slate-700';
}

export const SchedulesTab: React.FC<Props> = ({
  clients,
  onCreateClient,
  onCreatePlant,
  onActivatePlant,
  onCreateInverter,
  onUpdateInverterStatus,
  onDeleteClient
}) => {
  const [clientName, setClientName] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('CPF');
  const [documentNumber, setDocumentNumber] = useState('');
  const [plantClientId, setPlantClientId] = useState('');
  const [plantName, setPlantName] = useState('');
  const [saleDate, setSaleDate] = useState('');
  const [inverterPlantId, setInverterPlantId] = useState('');
  const [manufacturer, setManufacturer] = useState('');
  const [model, setModel] = useState('');
  const [serialNumber, setSerialNumber] = useState('');
  const [capacity, setCapacity] = useState('');
  const [initialStatus, setInitialStatus] = useState<'planned' | 'installed'>('planned');
  const [activationDates, setActivationDates] = useState<Record<number, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const plants = clients.flatMap((client) =>
    client.plants.map((plant) => ({ ...plant, client_name: client.name }))
  );
  const selectedPlantClientId = clients.some((client) => String(client.id) === plantClientId)
    ? plantClientId
    : clients[0]
    ? String(clients[0].id)
    : '';
  const selectedInverterPlantId = plants.some((plant) => String(plant.id) === inverterPlantId)
    ? inverterPlantId
    : plants[0]
    ? String(plants[0].id)
    : '';

  async function submitAction(action: () => Promise<void>) {
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await action();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'A operação não foi concluída.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateClient(event: React.FormEvent) {
    event.preventDefault();
    await submitAction(async () => {
      await onCreateClient({
        name: clientName,
        document_type: documentType,
        document_number: documentNumber
      });
      setClientName('');
      setDocumentNumber('');
    });
  }

  async function handleCreatePlant(event: React.FormEvent) {
    event.preventDefault();
    await submitAction(async () => {
      await onCreatePlant({
        client_id: Number(selectedPlantClientId),
        name: plantName,
        sale_date: saleDate
      });
      setPlantName('');
      setSaleDate('');
    });
  }

  async function handleCreateInverter(event: React.FormEvent) {
    event.preventDefault();
    await submitAction(async () => {
      await onCreateInverter({
        plant_id: Number(selectedInverterPlantId),
        manufacturer,
        model,
        serial_number: serialNumber,
        dc_capacity_kwp: Number(capacity),
        status: initialStatus
      });
      setManufacturer('');
      setModel('');
      setSerialNumber('');
      setCapacity('');
      setInitialStatus('planned');
    });
  }

  async function removeClient(client: ClientSummary) {
    if (!window.confirm(`Excluir ${client.name} e todas as plantas, inversores e leituras relacionados?`)) {
      return;
    }
    await submitAction(() => onDeleteClient(client.id));
  }

  function getActivationDate(plant: PlantSummary): string {
    return activationDates[plant.id] || new Date().toISOString().slice(0, 10);
  }

  return (
    <div className="space-y-6">
      {errorMsg && (
        <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleCreateClient} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <UserPlus className="w-4 h-4 text-sky-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Cadastrar Cliente</h2>
            <p className="text-xs text-slate-500">Identificação por CPF/CNPJ; o documento é armazenado normalizado e exibido mascarado.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome / Razão social</label>
            <input value={clientName} onChange={(event) => setClientName(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Tipo de documento</label>
            <select value={documentType} onChange={(event) => setDocumentType(event.target.value as DocumentType)} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="CPF">CPF</option>
              <option value="CNPJ">CNPJ</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">{documentType}</label>
            <input value={documentNumber} onChange={(event) => setDocumentNumber(event.target.value)} required inputMode="text" autoComplete="off" className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={submitting} className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Cadastrar cliente
        </button>
      </form>

      <form onSubmit={handleCreatePlant} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Building2 className="w-4 h-4 text-sky-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Cadastrar Planta / Projeto</h2>
            <p className="text-xs text-slate-500">Use um nome funcional, como Residência, Açaíteria ou Açougue.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Cliente</label>
            <select value={selectedPlantClientId} onChange={(event) => setPlantClientId(event.target.value)} required disabled={!clients.length} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="" disabled>Selecione...</option>
              {clients.map((client) => <option key={client.id} value={client.id}>{client.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Nome da planta</label>
            <input value={plantName} onChange={(event) => setPlantName(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Data da venda</label>
            <input type="date" value={saleDate} onChange={(event) => setSaleDate(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={submitting || !clients.length} className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Cadastrar planta
        </button>
      </form>

      <form onSubmit={handleCreateInverter} className="bg-white rounded-xl border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center gap-2">
          <Cable className="w-4 h-4 text-sky-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Cadastrar Inversor</h2>
            <p className="text-xs text-slate-500">A potência é atribuída ao inversor; SN passa a ser obrigatório quando instalado.</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          <div className="sm:col-span-3 lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Planta</label>
            <select value={selectedInverterPlantId} onChange={(event) => setInverterPlantId(event.target.value)} required disabled={!plants.length} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="" disabled>Selecione...</option>
              {plants.map((plant) => <option key={plant.id} value={plant.id}>{plant.client_name} / {plant.name}</option>)}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Fabricante</label>
            <input value={manufacturer} onChange={(event) => setManufacturer(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Modelo</label>
            <input value={model} onChange={(event) => setModel(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Potência DC (kWp)</label>
            <input type="number" step="0.01" min="0.01" value={capacity} onChange={(event) => setCapacity(event.target.value)} required className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Status inicial</label>
            <select value={initialStatus} onChange={(event) => setInitialStatus(event.target.value as 'planned' | 'installed')} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white">
              <option value="planned">Planejado</option>
              <option value="installed">Instalado</option>
            </select>
          </div>
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-xs font-semibold text-slate-700 mb-1">Número de série (SN)</label>
            <input value={serialNumber} onChange={(event) => setSerialNumber(event.target.value)} required={initialStatus === 'installed'} className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm" />
          </div>
        </div>
        <button disabled={submitting || !plants.length} className="rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          Cadastrar inversor
        </button>
      </form>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center gap-2">
          <Calendar className="w-4 h-4 text-sky-700" />
          <div>
            <h2 className="text-base font-bold text-slate-900">Clientes, Plantas e Inversores</h2>
            <p className="text-xs text-slate-500">Ativar a planta após a vistoria libera os inversores instalados para leitura.</p>
          </div>
        </div>
        <div className="divide-y divide-slate-200">
          {clients.map((client) => (
            <article key={client.id} className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">{client.name}</h3>
                  <p className="text-xs text-slate-500">{client.document_type}: {client.document_masked} · {client.total_capacity_kwp.toFixed(2)} kWp</p>
                </div>
                <button type="button" disabled={submitting} onClick={() => removeClient(client)} className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-rose-600 disabled:opacity-50" title="Excluir cliente e toda a hierarquia">
                  <Trash2 className="h-4 w-4" /> Excluir cliente
                </button>
              </div>

              <div className="mt-4 space-y-4">
                {client.plants.map((plant) => (
                  <div key={plant.id} className="rounded-lg border border-slate-200 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h4 className="font-semibold text-slate-800">{plant.name}</h4>
                        <p className="text-xs text-slate-500">
                          Venda: {plant.sale_date} · Capacidade: {plant.total_capacity_kwp.toFixed(2)} kWp
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClass(plant.overall_status)}`}>
                          {plant.overall_status}
                        </span>
                        {plant.activation_date ? (
                          <span className="text-xs text-slate-500">Ativada em {plant.activation_date}</span>
                        ) : (
                          <>
                            <input
                              type="date"
                              min={plant.sale_date}
                              value={getActivationDate(plant)}
                              onChange={(event) => setActivationDates((dates) => ({ ...dates, [plant.id]: event.target.value }))}
                              className="rounded border border-slate-300 px-2 py-1 text-xs"
                              aria-label={`Data de ativação da planta ${plant.name}`}
                            />
                            <button
                              type="button"
                              disabled={submitting}
                              onClick={() => submitAction(() => onActivatePlant(plant.id, getActivationDate(plant)))}
                              className="rounded bg-sky-800 px-2.5 py-1.5 text-xs font-semibold text-white disabled:opacity-50"
                            >
                              Registrar ativação
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="mt-3 overflow-x-auto">
                      <table className="w-full text-xs text-left">
                        <thead className="text-slate-500 uppercase">
                          <tr>
                            <th className="py-2 pr-3">Inversor</th>
                            <th className="py-2 pr-3">SN</th>
                            <th className="py-2 pr-3 text-right">Potência</th>
                            <th className="py-2 pr-3">Status</th>
                            <th className="py-2">Ação</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {plant.inverters.map((inverter) => (
                            <tr key={inverter.id}>
                              <td className="py-2 pr-3 font-medium text-slate-800">{inverter.manufacturer} {inverter.model}</td>
                              <td className="py-2 pr-3 text-slate-600">{inverter.serial_number || 'Ainda não registrado'}</td>
                              <td className="py-2 pr-3 text-right">{inverter.dc_capacity_kwp.toFixed(2)} kWp</td>
                              <td className="py-2 pr-3">
                                <span className={`rounded-full px-2 py-0.5 font-semibold ${statusClass(inverter.status)}`}>
                                  {inverter.status === 'planned' ? 'Planejado' : inverter.status === 'installed' ? 'Aguardando vistoria' : inverter.status === 'active' ? 'Ativo' : 'Desativado'}
                                </span>
                              </td>
                              <td className="py-2">
                                <InverterActions
                                  inverter={inverter}
                                  plantActivated={Boolean(plant.activation_date)}
                                  onUpdateStatus={onUpdateInverterStatus}
                                />
                              </td>
                            </tr>
                          ))}
                          {!plant.inverters.length && (
                            <tr><td colSpan={5} className="py-3 text-center text-slate-400">Nenhum inversor cadastrado.</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ))}
                {!client.plants.length && <p className="text-sm text-slate-400">Nenhuma planta cadastrada.</p>}
              </div>
            </article>
          ))}
          {!clients.length && <p className="p-8 text-center text-sm text-slate-500">Cadastre o primeiro cliente.</p>}
        </div>
      </section>
    </div>
  );
};
