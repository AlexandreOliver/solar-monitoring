import React, { useRef, useState } from 'react';
import { Cable, FileUp, Plus, Trash2 } from 'lucide-react';
import {
  ClientSummary,
  DiagramImportPreview,
  DocumentType,
  InitialInverterStatus,
  PlantOnboardingInput
} from '../types';

interface Props {
  clients: ClientSummary[];
  onPreviewDiagram: (file: File) => Promise<DiagramImportPreview>;
  onSubmit: (input: PlantOnboardingInput) => Promise<void>;
}

interface InverterDraft {
  id: number;
  manufacturer: string;
  model: string;
  serial_number: string;
  dc_capacity_kwp: string;
  status: InitialInverterStatus;
}

const inputClass = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const buttonClass = 'rounded-lg bg-sky-800 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50';
const maxPdfSize = 10 * 1024 * 1024;

export const PlantOnboardingForm: React.FC<Props> = ({
  clients,
  onPreviewDiagram,
  onSubmit
}) => {
  const plants = clients.flatMap((client) =>
    client.plants.map((plant) => ({
      id: plant.id,
      client_name: client.name,
      name: plant.name
    }))
  );
  const fileInput = useRef<HTMLInputElement>(null);
  const nextRowId = useRef(0);
  const newInverterRow = (
    values: Partial<Omit<InverterDraft, 'id'>> = {}
  ): InverterDraft => ({
    id: nextRowId.current++,
    manufacturer: values.manufacturer || '',
    model: values.model || '',
    serial_number: values.serial_number || '',
    dc_capacity_kwp: values.dc_capacity_kwp || '',
    status: values.status || 'planned'
  });

  const [clientMode, setClientMode] = useState<'new' | 'existing'>('new');
  const [targetMode, setTargetMode] = useState<'new_plant' | 'existing_plant'>('new_plant');
  const [selectedClientId, setSelectedClientId] = useState(
    clients[0] ? String(clients[0].id) : ''
  );
  const [selectedPlantId, setSelectedPlantId] = useState(
    plants[0] ? String(plants[0].id) : ''
  );
  const [clientName, setClientName] = useState('');
  const [documentType, setDocumentType] = useState<DocumentType>('CPF');
  const [documentNumber, setDocumentNumber] = useState('');
  const [plantName, setPlantName] = useState('');
  const [saleDate, setSaleDate] = useState('');
  const [inverters, setInverters] = useState<InverterDraft[]>(() => [newInverterRow()]);
  const [importedClientName, setImportedClientName] = useState<string | null>(null);
  const [importMessage, setImportMessage] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [diagramImported, setDiagramImported] = useState(false);

  function updateInverter(id: number, patch: Partial<InverterDraft>) {
    setInverters((rows) =>
      rows.map((row) => (row.id === id ? { ...row, ...patch } : row))
    );
  }

  function hasInverterData(row: InverterDraft): boolean {
    return Boolean(
      row.manufacturer.trim() ||
        row.model.trim() ||
        row.serial_number.trim() ||
        row.dc_capacity_kwp.trim()
    );
  }

  async function handleDiagramSelected(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (file.size > maxPdfSize) {
      setImportError('O PDF deve ter no máximo 10 MB.');
      setImportMessage(null);
      return;
    }

    setExtracting(true);
    setImportError(null);
    setImportMessage(null);
    try {
      const preview = await onPreviewDiagram(file);
      const isExistingRowsEmpty = inverters.every((row) => !hasInverterData(row));
      const importedRows = preview.inverters.map((candidate) =>
        newInverterRow({
          manufacturer: candidate.manufacturer,
          model: candidate.model,
          dc_capacity_kwp:
            candidate.dc_capacity_kwp === null
              ? ''
              : String(candidate.dc_capacity_kwp)
        })
      );
      if (importedRows.length) {
        setInverters((rows) =>
          isExistingRowsEmpty ? importedRows : [...rows, ...importedRows]
        );
      }
      if (preview.client_name) {
        setImportedClientName(preview.client_name);
        if (targetMode === 'new_plant' && clientMode === 'new' && !clientName.trim()) {
          setClientName(preview.client_name);
        }
      }
      setDiagramImported(true);
      setImportMessage(
        importedRows.length
          ? `${importedRows.length} inversor(es) sugerido(s). Revise e complete os campos antes de salvar.`
          : 'Não foram identificados inversores automaticamente. Você pode adicioná-los manualmente.'
      );
    } catch (error) {
      setImportError(
        error instanceof Error ? error.message : 'Não foi possível importar o diagrama.'
      );
    } finally {
      setExtracting(false);
    }
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);

    if (targetMode === 'existing_plant' && !selectedPlantId) {
      setFormError('Selecione uma planta existente.');
      return;
    }
    if (targetMode === 'new_plant' && clientMode === 'existing' && !selectedClientId) {
      setFormError('Selecione um cliente existente.');
      return;
    }
    if (targetMode === 'new_plant' && clientMode === 'new' && !clientName.trim()) {
      setFormError('Informe o nome do cliente.');
      return;
    }

    const rowsWithData = inverters.filter(hasInverterData);
    const invalidRow = rowsWithData.find(
      (row) =>
        !row.manufacturer.trim() ||
        !row.model.trim() ||
        !Number.isFinite(Number(row.dc_capacity_kwp)) ||
        Number(row.dc_capacity_kwp) <= 0 ||
        (row.status === 'installed' && !row.serial_number.trim())
    );
    if (invalidRow) {
      setFormError(
        'Complete fabricante, modelo e potência de cada inversor; inversores instalados também exigem SN.'
      );
      return;
    }
    if (targetMode === 'existing_plant' && !rowsWithData.length) {
      setFormError('Informe ao menos um inversor para adicionar à planta.');
      return;
    }

    const serialKeys = rowsWithData
      .filter((row) => row.serial_number.trim())
      .map(
        (row) =>
          `${row.manufacturer.trim().toLowerCase()}|${row.serial_number
            .trim()
            .toLowerCase()}`
      );
    if (new Set(serialKeys).size !== serialKeys.length) {
      setFormError('O mesmo fabricante e SN não podem aparecer mais de uma vez.');
      return;
    }

    setSaving(true);
    try {
      const inverterInputs = rowsWithData.map((row) => ({
        manufacturer: row.manufacturer.trim(),
        model: row.model.trim(),
        serial_number: row.serial_number.trim(),
        dc_capacity_kwp: Number(row.dc_capacity_kwp),
        status: row.status
      }));
      if (targetMode === 'existing_plant') {
        await onSubmit({
          mode: 'existing_plant',
          plant_id: Number(selectedPlantId),
          inverters: inverterInputs
        });
      } else {
        await onSubmit({
          mode: 'new_plant',
          client:
            clientMode === 'existing'
              ? { mode: 'existing', client_id: Number(selectedClientId) }
              : {
                  mode: 'new',
                  name: clientName.trim(),
                  document_type: documentType,
                  document_number: documentNumber
                },
          plant: { name: plantName, sale_date: saleDate },
          inverters: inverterInputs
        });
      }
      setTargetMode('new_plant');
      setClientMode('new');
      setClientName('');
      setDocumentType('CPF');
      setDocumentNumber('');
      setPlantName('');
      setSaleDate('');
      setInverters([newInverterRow()]);
      setImportedClientName(null);
      setImportMessage(null);
      setDiagramImported(false);
    } catch (error) {
      setFormError(error instanceof Error ? error.message : 'Não foi possível salvar o cadastro.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="space-y-5 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div>
        <h2 className="text-base font-bold text-slate-900">
          {targetMode === 'existing_plant'
            ? 'Adicionar inversores a uma planta'
            : 'Cadastrar cliente, planta e inversores'}
        </h2>
        <p className="mt-1 text-xs text-slate-500">
          Crie uma planta e seus inversores ou adicione inversores a uma planta existente.
        </p>
      </div>

      <fieldset className="space-y-3">
        <legend className="text-xs font-semibold text-slate-700">Ação</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="target-mode"
              value="new_plant"
              checked={targetMode === 'new_plant'}
              onChange={() => setTargetMode('new_plant')}
            />
            Criar planta
          </label>
          <label className="inline-flex items-center gap-2">
            <input
              type="radio"
              name="target-mode"
              value="existing_plant"
              checked={targetMode === 'existing_plant'}
              disabled={!plants.length}
              onChange={() => setTargetMode('existing_plant')}
            />
            Adicionar inversores a planta existente
          </label>
        </div>
      </fieldset>

      {targetMode === 'existing_plant' ? (
        <label className="block text-xs font-semibold text-slate-700">
          Planta
          <select
            aria-label="Planta existente"
            value={selectedPlantId}
            onChange={(event) => setSelectedPlantId(event.target.value)}
            required
            className={`${inputClass} mt-1 bg-white`}
          >
            <option value="">Selecione uma planta...</option>
            {plants.map((plant) => (
              <option key={plant.id} value={plant.id}>
                {plant.client_name} / {plant.name}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <>
          <fieldset className="space-y-3">
            <legend className="text-xs font-semibold text-slate-700">Cliente</legend>
            <div className="flex flex-wrap gap-4 text-sm">
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="client-mode"
                  value="new"
                  checked={clientMode === 'new'}
                  onChange={() => setClientMode('new')}
                />
                Novo cliente
              </label>
              <label className="inline-flex items-center gap-2">
                <input
                  type="radio"
                  name="client-mode"
                  value="existing"
                  checked={clientMode === 'existing'}
                  disabled={!clients.length}
                  onChange={() => setClientMode('existing')}
                />
                Cliente existente
              </label>
            </div>
            {clientMode === 'existing' ? (
              <select
                aria-label="Cliente existente"
                value={selectedClientId}
                onChange={(event) => setSelectedClientId(event.target.value)}
                required
                className={inputClass}
              >
                <option value="">Selecione um cliente...</option>
                {clients.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.name} · {client.document_type}: {client.document_masked}
                  </option>
                ))}
              </select>
            ) : (
              <div className="grid gap-3 sm:grid-cols-3">
                <label className="text-xs font-semibold text-slate-700">
                  Nome / Razão social
                  <input
                    value={clientName}
                    onChange={(event) => setClientName(event.target.value)}
                    required
                    className={`${inputClass} mt-1`}
                  />
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  Tipo de documento
                  <select
                    value={documentType}
                    onChange={(event) => setDocumentType(event.target.value as DocumentType)}
                    className={`${inputClass} mt-1 bg-white`}
                  >
                    <option value="CPF">CPF</option>
                    <option value="CNPJ">CNPJ</option>
                  </select>
                </label>
                <label className="text-xs font-semibold text-slate-700">
                  {documentType}
                  <input
                    value={documentNumber}
                    onChange={(event) => setDocumentNumber(event.target.value)}
                    required
                    autoComplete="off"
                    className={`${inputClass} mt-1`}
                  />
                </label>
              </div>
            )}
            {importedClientName && (
              <p className="text-xs text-slate-500">
                Nome encontrado no diagrama: {importedClientName}
                {clientMode === 'existing' && ' (o cliente selecionado não será alterado).'}
              </p>
            )}
          </fieldset>

          <fieldset className="grid gap-3 sm:grid-cols-2">
            <legend className="text-xs font-semibold text-slate-700">Planta / projeto</legend>
            <label className="text-xs font-semibold text-slate-700">
              Nome funcional da planta
              <input
                value={plantName}
                onChange={(event) => setPlantName(event.target.value)}
                required
                placeholder="Ex.: Residência, Açaíteria"
                className={`${inputClass} mt-1`}
              />
            </label>
            <label className="text-xs font-semibold text-slate-700">
              Data da venda
              <input
                type="date"
                value={saleDate}
                onChange={(event) => setSaleDate(event.target.value)}
                required
                className={`${inputClass} mt-1`}
              />
            </label>
          </fieldset>
        </>
      )}

      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
              <Cable className="h-4 w-4 text-sky-700" />
              Inversores
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              A importação sugere fabricante, modelo e potência DC; confira os valores e informe cada SN.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <input
              ref={fileInput}
              type="file"
              accept="application/pdf,.pdf"
              aria-label="Selecionar diagrama unifilar em PDF"
              className="hidden"
              onChange={handleDiagramSelected}
            />
            <button
              type="button"
              disabled={extracting || diagramImported}
              onClick={() => fileInput.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-sky-200 px-3 py-2 text-sm font-semibold text-sky-800 disabled:opacity-50"
            >
              <FileUp className="h-4 w-4" />
              {extracting ? 'Lendo diagrama...' : diagramImported ? 'Diagrama importado' : 'Importar diagrama'}
            </button>
            <button
              type="button"
              onClick={() => setInverters((rows) => [...rows, newInverterRow()])}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700"
            >
              <Plus className="h-4 w-4" />
              Adicionar inversor
            </button>
          </div>
        </div>
        {importMessage && <p className="text-xs text-emerald-700">{importMessage}</p>}
        {importError && <p className="text-xs text-rose-700">{importError}</p>}
        {inverters.map((inverter, index) => (
          <fieldset key={inverter.id} className="rounded-lg border border-slate-200 p-3">
            <div className="mb-3 flex items-center justify-between">
              <legend className="text-xs font-semibold text-slate-700">
                Inversor {index + 1}
              </legend>
              <button
                type="button"
                aria-label={`Remover inversor ${index + 1}`}
                onClick={() =>
                  setInverters((rows) => rows.filter((row) => row.id !== inverter.id))
                }
                className="inline-flex items-center gap-1 text-xs text-slate-500 hover:text-rose-700"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remover
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <label className="text-xs font-semibold text-slate-700">
                Fabricante
                <input
                  value={inverter.manufacturer}
                  onChange={(event) =>
                    updateInverter(inverter.id, { manufacturer: event.target.value })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Modelo
                <input
                  value={inverter.model}
                  onChange={(event) => updateInverter(inverter.id, { model: event.target.value })}
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Potência DC (kWp)
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={inverter.dc_capacity_kwp}
                  onChange={(event) =>
                    updateInverter(inverter.id, { dc_capacity_kwp: event.target.value })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Número de série (SN)
                <input
                  value={inverter.serial_number}
                  onChange={(event) =>
                    updateInverter(inverter.id, { serial_number: event.target.value })
                  }
                  className={`${inputClass} mt-1`}
                />
              </label>
              <label className="text-xs font-semibold text-slate-700">
                Status inicial
                <select
                  value={inverter.status}
                  onChange={(event) =>
                    updateInverter(inverter.id, {
                      status: event.target.value as InitialInverterStatus
                    })
                  }
                  className={`${inputClass} mt-1 bg-white`}
                >
                  <option value="planned">Planejado</option>
                  <option value="installed">Instalado</option>
                </select>
              </label>
            </div>
          </fieldset>
        ))}
      </section>

      {formError && <p className="text-sm text-rose-700">{formError}</p>}
      <button disabled={saving || extracting} className={buttonClass}>
        {saving
          ? 'Salvando...'
          : targetMode === 'existing_plant'
            ? 'Adicionar inversores à planta'
            : 'Salvar cliente, planta e inversores'}
      </button>
    </form>
  );
};
