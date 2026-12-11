# Banco de dados — Monitoramento Solar

## 1. Visão geral

O backend usa SQLite via `better-sqlite3`. Por padrão, o arquivo é `backend/solar_monitoring.db`; `SOLAR_MONITORING_DB_PATH` pode apontar para outro arquivo. Conexão, schema, versionamento e seed ficam em [database.ts](../backend/src/infra/database.ts). O schema é versionado com `PRAGMA user_version` (versão atual: `5`).

## 2. Relacionamentos

```text
clients (1) ── (N) plants (1) ── (N) inverters (1) ── (N) readings
```

- Um cliente pode ter várias plantas/projetos.
- Uma planta pode ter vários inversores; a data de ativação é compartilhada no nível da planta.
- Cada inversor guarda sua potência DC, fabricante, modelo, SN e estado operacional.
- Cada leitura referencia um único inversor. Exclusões em cascata removem descendentes; desativar um inversor, em vez de excluir, preserva seu histórico.

O formulário unificado grava cliente (quando novo), planta e inversores dentro de uma transação SQLite; ao adicionar inversores a uma planta existente, grava somente os novos inversores na mesma unidade transacional. A prévia do diagrama não altera o banco: o PDF é processado em memória e descartado, sem tabela nem arquivo persistido. Portanto, a importação não adiciona tabelas nem altera a versão do schema.

## 3. Tabelas

### `clients`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária autoincremental. |
| `name` | `TEXT` | Nome/razão social obrigatório. |
| `document_type` | `TEXT` | Obrigatório; `CPF` ou `CNPJ`. |
| `document_number` | `TEXT` | Documento normalizado; CPF em dígitos, CNPJ em letras maiúsculas/dígitos. |
| `created_at` | `TEXT` | Timestamp SQLite. |

`UNIQUE(document_type, document_number)` impede documento duplicado do mesmo tipo. O backend valida dígitos verificadores antes da inserção. CPF/CNPJ são dados pessoais; o endpoint de listagem retorna somente uma máscara, nunca o valor completo.

### `plants`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `client_id` | `INTEGER` | FK `clients.id`, `ON DELETE CASCADE`. |
| `name` | `TEXT` | Rótulo funcional obrigatório. Único por cliente (`UNIQUE(client_id, name)`). |
| `sale_date` | `TEXT` | Data da venda obrigatória (`YYYY-MM-DD`). |
| `activation_date` | `TEXT` | Data de ativação; `NULL` enquanto aguarda vistoria/liberação. |
| `created_at` | `TEXT` | Timestamp SQLite. |

### `inverters`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `plant_id` | `INTEGER` | FK `plants.id`, `ON DELETE CASCADE`. |
| `manufacturer` | `TEXT` | Fabricante obrigatório. |
| `model` | `TEXT` | Modelo obrigatório. |
| `serial_number` | `TEXT` | SN; pode ser `NULL` somente enquanto `planned`. |
| `dc_capacity_kwp` | `REAL` | Potência DC atribuída ao inversor; maior que zero. |
| `status` | `TEXT` | Um de `planned`, `installed`, `active`, `decommissioned`; padrão `planned`. |
| `created_at` | `TEXT` | Timestamp SQLite. |

Um índice único parcial `unique_inverter_manufacturer_serial` aplica unicidade a fabricante + SN, sem diferenciar caixa e ignorando SN nulo/vazio. `installed`, `active` e `decommissioned` exigem fabricante, modelo e SN. A API controla as transições e exige planta ativada para status `active`.

### `readings`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `inverter_id` | `INTEGER` | FK `inverters.id`, `ON DELETE CASCADE`. |
| `reading_date` | `TEXT` | Data válida `YYYY-MM-DD`, estritamente posterior à ativação. Leituras diárias novas e todas as edições exigem data anterior a hoje; validação feita pela API. |
| `expected_kwh` | `REAL` | Snapshot positivo calculado pelo backend com a capacidade individual. |
| `actual_kwh` | `REAL` | Geração real, zero ou maior. |
| `observations` | `TEXT` | Texto opcional; padrão vazio. |
| `created_at` | `TEXT` | Timestamp SQLite. |
| `cycle_id` | `INTEGER` | FK para o ciclo de leitura que contém este registro. |
| `cycle_step` | `INTEGER` | Número da leitura dentro do ciclo; maior que zero. |

O índice `unique_reading_cycle_step` permite uma leitura por passo dentro de cada ciclo. `stage` não é persistido: a API deriva rótulos como `Dia 3`, `6 Meses` e `1 Ano` do tipo, intervalo e passo do ciclo. Somente inversores ativos podem receber leituras; essa condição e as datas são verificadas pela API.

Leituras diárias novas devem representar um dia completo já encerrado e corresponder a um passo do ciclo diário selecionado. Datas dentro da janela podem ser lançadas fora de ordem; datas fora dela são rejeitadas. Leituras semestrais correspondem a passos do ciclo de seis meses; a criação mantém a regra anterior de data, enquanto edições exigem data passada.

### `inverter_followups`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `inverter_id` | `INTEGER` | FK do inversor, com exclusão em cascata. |
| `status` | `TEXT` | `open`, `monitoring` ou `resolved`. |
| `opened_at` | `TEXT` | Data/hora de abertura ou reabertura. |
| `resolved_at` | `TEXT` | Data de resolução, quando houver. |
| `final_observation` | `TEXT` | Observação final opcional ao resolver. |

Um índice único parcial permite somente um caso ativo por inversor. O caso é criado automaticamente quando a situação calculada é `Acompanhar` ou `Verificar Usina`; melhora futura de leitura não encerra automaticamente o caso.

### `followup_actions`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `followup_id` | `INTEGER` | FK do acompanhamento, com exclusão em cascata. |
| `action_date` | `TEXT` | Data da ação realizada. |
| `action_type` | `TEXT` | Limpeza, inspeção, diagnóstico, contato, ajuste, reparo ou outra ação. |
| `description` | `TEXT` | Descrição obrigatória da ação. |
| `result` | `TEXT` | `resolved`, `monitoring` ou `not_resolved`. |
| `created_at` | `TEXT` | Data/hora do registro. |

Uma ação com resultado `resolved` encerra o caso. `monitoring` e `not_resolved` mantêm o caso em acompanhamento.

### `reading_cycles`

| Coluna | Tipo | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária. |
| `inverter_id` | `INTEGER` | FK do inversor, com exclusão em cascata. |
| `cycle_number` | `INTEGER` | Número sequencial do ciclo por inversor. |
| `cycle_type` | `TEXT` | `initial` para Ciclo 1 ou `followup` para ciclos adicionais. |
| `schedule_type` | `TEXT` | `daily` ou `semiannual`; identifica a programação do ciclo. |
| `interval_value` | `INTEGER` | Quantidade da unidade entre leituras do ciclo. |
| `interval_unit` | `TEXT` | `day` ou `month`. |
| `reading_count` | `INTEGER` | Número de leituras previstas para o ciclo. |
| `started_at` | `TEXT` | Data inicial do ciclo. |
| `completed_at` | `TEXT` | Data opcional de conclusão. |
| `status` | `TEXT` | `open` ou `completed`. |
| `source_followup_id` | `INTEGER` | Acompanhamento que originou um ciclo adicional, quando houver. |

Pode haver um ciclo aberto por inversor e tipo de programação, permitindo que o ciclo diário e o semestral coexistam. O ciclo diário usa intervalo de 1 dia e 7 leituras; o ciclo semestral usa intervalo de 6 meses e 2 leituras. Os valores ficam registrados no ciclo para não mudar sua agenda se as configurações padrão forem alteradas no futuro.

No ciclo semestral, o passo 1 vence seis meses após `started_at` e o passo 2 vence doze meses após `started_at`. Cada leitura mede um intervalo próprio de seis meses e usa 180 dias para a geração esperada. No ciclo diário, o backend deriva o passo pela data de geração; Dia 1 é `started_at + 1 dia` e Dia 7 é `started_at + 7 dias`. A migration da versão 5 configura os ciclos existentes, associa leituras diárias e converte os antigos marcos `6 Meses` e `1 Ano` nos passos 1 e 2 do ciclo semestral, sem descartar geração real, snapshots ou observações.

## 4. Campos calculados

Não são persistidos como colunas:

- Geração esperada de cada etapa, eficiência e classificação de leitura (`OK`, `Atenção`, `Alerta Crítico`).
- Métricas do inversor (média dos Dias 1–7, eficiência dos marcos, contagem de etapas e status).
- Totais de capacidade e status agregado de planta/cliente.
- Datas de fim de ciclo e prazos de 6/12 meses.
- Datas de geração e datas para lançar as etapas diárias, datas previstas dos marcos e status das leituras pendentes; são calculados pela API para a agenda e não persistidos.

Fórmula para snapshot da leitura:

```text
mensal estimada = dc_capacity_kwp × 114
leitura diária = mensal estimada / 30
cada intervalo semestral (passos 6 Meses e 1 Ano) = mensal estimada × 6
```

Alterar a potência do inversor não recalcula leituras anteriores. Ao editar somente data, geração real ou observação, o snapshot não muda. Se a leitura for movida para outro tipo de ciclo ou passo, o backend recalcula `expected_kwh` com a potência atual do inversor e o intervalo do ciclo.

## 5. Integridade e lifecycle

- `PRAGMA foreign_keys = ON` ativa validação de FKs.
- A ativação da planta promove inversores `installed` para `active` dentro da mesma transação.
- Inversores planejados não são promovidos automaticamente. Equipamentos instalados após ativar a planta exigem ativação explícita.
- Um equipamento desativado não aceita leituras novas; os registros existentes continuam associados a ele.
- A eficiência agregada não deve somar produções ou expectativas de equipamentos distintos. Cada inversor é avaliado separadamente; estados podem ser agregados para exibição.

## 6. Inicialização, seed e dados existentes

Uma base vazia recebe dados fictícios demonstrativos com quinze clientes, dezessete plantas e vinte e um inversores. Os documentos e SNs do seed são fictícios e não representam clientes reais.

O seed cobre os quatro estados de inversor (`planned`, `installed`, `active`, `decommissioned`), plantas ativadas e sem ativação, vários perfis de eficiência e marcos semestrais/anuais. Entre os 12 novos cenários, quatro plantas aguardam vistoria com inversores instalados, duas aguardam a instalação do inversor e seis têm inversores ativos com etapas futuras ainda sem leituras. As leituras respeitam a regra: Dia 1 ocorre no dia seguinte à ativação.

Para testes locais separados, defina `SOLAR_MONITORING_DB_PATH` antes de iniciar o backend, por exemplo `SOLAR_MONITORING_DB_PATH=solar_monitoring_demo.db`. Bases existentes não são re-seedadas automaticamente.

Uma base da versão anterior (`user_version = 1`) é migrada transacionalmente para a versão `2`. Para cada inversor com leitura `Dia 1` exatamente na data de ativação, a migração remove essa leitura e renomeia as etapas diárias seguintes (`Dia 2`→`Dia 1` até `Dia 7`→`Dia 6`), preservando datas, geração real e observações. Etapas não registradas permanecem ausentes; nenhuma leitura é criada. Se houver outra etapa na data de ativação ou uma inconsistência que possa causar conflito, a migração é revertida e a inicialização falha para preservar os dados. Leituras existentes fora desses casos não são removidas.

Bases desconhecidas são rejeitadas para evitar alteração acidental. A versão anterior do protótipo tinha as tabelas `clients` e `readings` no modelo antigo. Como esse modelo não contém documento de cliente nem relações confiáveis de planta/inversor, sua recriação é destrutiva e requer duas proteções:

1. Confirme que é uma base local de demonstração e faça cópia de segurança.
2. Inicialize uma vez com `SOLAR_MONITORING_RESET_LEGACY_DEMO=true`.

Exemplo PowerShell, na pasta `backend`:

```powershell
$env:SOLAR_MONITORING_RESET_LEGACY_DEMO = 'true'
npm run dev
```

Ao iniciar, o backend recria apenas o schema legado reconhecido e define `user_version = 2`. Não defina a variável para qualquer base que contenha dados reais; após o reset, remova a variável do terminal com `$env:SOLAR_MONITORING_RESET_LEGACY_DEMO = $null`. Uma migração de dados do legado não é implementada.

## 7. Próxima evolução

SQLite atende ao protótipo local. PostgreSQL pode ser avaliado para uso multiusuário/centralizado ou integração com ERP. Nessa transição, mapear os IDs internos aos IDs do ERP, configurar migrations controladas, autenticação/autorização, auditoria, backup e política de retenção.

Para as regras funcionais e contratos HTTP, consulte [funcionalidades.md](funcionalidades.md) e [modelagem-clientes-plantas-inversores.md](modelagem-clientes-plantas-inversores.md).
