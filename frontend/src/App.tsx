import { useEffect, useState, useCallback } from 'react';
import { BarChart3, ClipboardList, CalendarCheck, SunMedium } from 'lucide-react';
import { ClientSummary, Reading, Stage } from './types';
import { DashboardTab } from './components/DashboardTab';
import { ReadingsTab } from './components/ReadingsTab';
import { SchedulesTab } from './components/SchedulesTab';

type TabKey = 'dashboard' | 'readings' | 'schedules';

export default function App() {
  const [activeTab, setActiveTab] = useState<TabKey>('dashboard');
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [readings, setReadings] = useState<Reading[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedClientFilter, setSelectedClientFilter] = useState<string>('ALL');

  const fetchAll = useCallback(async () => {
    try {
      const [clientsRes, readingsRes] = await Promise.all([
        fetch('/api/clients'),
        fetch('/api/readings')
      ]);
      if (clientsRes.ok) {
        setClients(await clientsRes.json());
      }
      if (readingsRes.ok) {
        setReadings(await readingsRes.json());
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  async function handleCreateReading(payload: {
    client_id: number;
    reading_date: string;
    stage: Stage;
    expected_kwh: number;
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
    await fetch(`/api/readings/${id}`, { method: 'DELETE' });
    await fetchAll();
  }

  async function handleCreateClient(payload: {
    name: string;
    capacity_kwp: number;
    activation_date: string;
    inverter_model: string;
    notes: string;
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

  async function handleDeleteClient(id: number) {
    await fetch(`/api/clients/${id}`, { method: 'DELETE' });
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
            onDeleteReading={handleDeleteReading}
          />
        ) : (
          <SchedulesTab
            clients={clients}
            onCreateClient={handleCreateClient}
            onDeleteClient={handleDeleteClient}
          />
        )}
      </main>
    </div>
  );
}
