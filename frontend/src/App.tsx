import { useEffect, useState, useCallback } from 'react';
import { BarChart3, ClipboardList, CalendarCheck, SunMedium } from 'lucide-react';
import { ClientSummary, DocumentType, InverterStatus, Reading, Stage } from './types';
import { DashboardTab } from './components/DashboardTab';
import { ReadingsTab } from './components/ReadingsTab';
import { SchedulesTab } from './components/SchedulesTab';

type TabKey = 'dashboard' | 'readings' | 'schedules';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('ALL');

  const fetchAll = useCallback(async () => {
    try {
      const [clientsRes, readingsRes] = await Promise.all([
        fetch('/api/clients'),
        fetch('/api/readings')
      ]);
      if (!clientsRes.ok || !readingsRes.ok) {
        throw new Error('Não foi possível carregar os dados do monitoramento.');
      }
      setClients(await clientsRes.json());
      setReadings(await readingsRes.json());
      setLoadError(null);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Erro ao carregar dados.');
      throw err;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll().catch(() => undefined);
  }, [fetchAll]);

  async function handleCreateReading(payload: {
    inverter_id: number;
    reading_date: string;
    stage: Stage;
    actual_kwh: number;
    observations: string;
  }) {
    const res = await fetch('/api/readings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao salvar leitura');
    await fetchAll();
  }

  async function handleDeleteReading(id: number) {
    const res = await fetch(`/api/readings/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Não foi possível excluir a leitura.');
    await fetchAll();
  }

  async function handleUpdateReading(id: number, payload: {
    reading_date: string;
    stage: Stage;
    actual_kwh: number;
    observations: string;
  }) {
    const res = await fetch(`/api/readings/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar leitura');
    await fetchAll();
  }

  async function handleCreateClient(payload: {
    name: string;
    document_type: DocumentType;
    document_number: string;
  }) {
    const res = await fetch('/api/clients', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao criar cliente');
    await fetchAll();
  }

  async function handleUpdateClient(id: number, payload: {
    name: string;
    document_type: DocumentType;
    document_number: string;
  }) {
    const res = await fetch(`/api/clients/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar cliente');
    await fetchAll();
  }

  async function handleCreatePlant(payload: {
    client_id: number;
    name: string;
    sale_date: string;
  }) {
    const res = await fetch('/api/plants', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao criar planta');
    await fetchAll();
  }

  async function handleActivatePlant(id: number, activation_date: string) {
    const res = await fetch(`/api/plants/${id}/activate`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ activation_date })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao ativar planta');
    await fetchAll();
  }

  async function handleUpdatePlant(id: number, payload: {
    name: string;
    sale_date: string;
    activation_date?: string;
  }) {
    const res = await fetch(`/api/plants/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar planta');
    await fetchAll();
  }

  async function handleCreateInverter(payload: {
    plant_id: number;
    manufacturer: string;
    model: string;
    serial_number: string;
    dc_capacity_kwp: number;
    status: 'planned' | 'installed';
  }) {
    const res = await fetch('/api/inverters', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao cadastrar inversor');
    await fetchAll();
  }

  async function handleUpdateInverterStatus(
    id: number,
    status: InverterStatus,
    serial_number?: string
  ) {
    const res = await fetch(`/api/inverters/${id}/status`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ status, serial_number })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar inversor');
    await fetchAll();
  }

  async function handleUpdateInverter(id: number, payload: {
    manufacturer: string;
    model: string;
    serial_number: string;
    dc_capacity_kwp: number;
  }) {
    const res = await fetch(`/api/inverters/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Erro ao atualizar inversor');
    await fetchAll();
  }

  async function handleDeleteClient(id: number) {
    const res = await fetch(`/api/clients/${id}`, { method: 'DELETE' });
    if (!res.ok) throw new Error('Não foi possível excluir o cliente.');
    if (selectedClientFilter === String(id)) {
      setSelectedClientFilter('ALL');
    }
    await fetchAll();
  }

  function handleSelectClientFromDashboard(clientId: number) {
    setSelectedClientFilter(String(clientId));
    setActiveTab('readings');
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-900 text-white border-b border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-lg bg-amber-500/20 text-amber-400">
              <SunMedium className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">Monitoramento Solar Pós-Vendas</h1>
              <p className="text-xs text-slate-400">
                Ciclo inicial (7 dias), 6 meses e 1 ano • React + Express + TypeScript + SQLite
              </p>
            </div>
          </div>

          <nav className="flex gap-1 bg-slate-800 p-1 rounded-xl">
            <button
              type="button"
              onClick={() => setActiveTab('dashboard')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'dashboard'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <BarChart3 className="w-4 h-4" />
              Painel & Alertas
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('readings')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'readings'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ClipboardList className="w-4 h-4" />
              Leituras
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('schedules')}
              className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors ${
                activeTab === 'schedules'
                  ? 'bg-sky-700 text-white'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CalendarCheck className="w-4 h-4" />
              Clientes & Prazos
            </button>
          </nav>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {loading ? (
          <div className="text-center py-12 text-slate-500 text-sm">Carregando dados...</div>
        ) : loadError ? (
          <div className="text-center py-12 text-rose-700 text-sm">{loadError}</div>
        ) : activeTab === 'dashboard' ? (
          <DashboardTab
            clients={clients}
            readings={readings}
            onSelectClientFilter={handleSelectClientFromDashboard}
          />
        ) : activeTab === 'readings' ? (
          <ReadingsTab
            clients={clients}
            readings={readings}
            selectedClientFilter={selectedClientFilter}
            onChangeClientFilter={setSelectedClientFilter}
            onCreateReading={handleCreateReading}
            onUpdateReading={handleUpdateReading}
            onDeleteReading={handleDeleteReading}
          />
        ) : (
          <SchedulesTab
            clients={clients}
            onCreateClient={handleCreateClient}
            onUpdateClient={handleUpdateClient}
            onCreatePlant={handleCreatePlant}
            onUpdatePlant={handleUpdatePlant}
            onActivatePlant={handleActivatePlant}
            onCreateInverter={handleCreateInverter}
            onUpdateInverter={handleUpdateInverter}
            onUpdateInverterStatus={handleUpdateInverterStatus}
            onDeleteClient={handleDeleteClient}
          />
        )}
      </main>
    </div>
  );
}
