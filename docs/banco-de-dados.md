# Banco de dados — Monitoramento Solar

## 1. Visão geral

O backend usa SQLite por meio da biblioteca `better-sqlite3`. O arquivo do banco é `backend/solar_monitoring.db`, criado e inicializado quando o backend inicia. A conexão e a definição do schema estão em `backend/src/infra/database.ts`.

O banco possui duas tabelas: `clients` (clientes/usinas) e `readings` (leituras de geração). Eficiência, status, médias, contagem de dias e datas dos marcos não são armazenados: são calculados pela API a partir dos dados persistidos.

## 2. Relacionamento

```text
clients (1) ──────── (N) readings
                 client_id
```

Uma usina pode ter várias leituras. Toda leitura pertence a um cliente existente. A exclusão do cliente remove suas leituras relacionadas por meio de `ON DELETE CASCADE`.

## 3. Tabela `clients`

Armazena o cadastro básico de cada cliente/usina.

| Coluna | Tipo SQLite | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária autoincremental. |
| `name` | `TEXT` | Obrigatório e único; nome do cliente. |
| `sale_date` | `TEXT` | Data da venda no formato `YYYY-MM-DD`; novos cadastros informam esse valor. Pode ser `NULL` em cadastros anteriores à inclusão da coluna. |
| `capacity_kwp` | `REAL` | Obrigatório e maior que zero; potência da usina em kWp. |
| `activation_date` | `TEXT` | Obrigatório; data de ativação, usada para calcular os prazos. |
| `inverter_model` | `TEXT` | Opcional; padrão `''` (string vazia). |
| `notes` | `TEXT` | Observações da usina; padrão `''`. |
| `created_at` | `TEXT` | Data/hora de criação gerada pelo SQLite com `CURRENT_TIMESTAMP`. |

O banco não define um índice adicional para `name`; a restrição `UNIQUE` garante a unicidade.

## 4. Tabela `readings`

Armazena cada registro de geração informado para uma etapa de acompanhamento.

| Coluna | Tipo SQLite | Regras e finalidade |
| --- | --- | --- |
| `id` | `INTEGER` | Chave primária autoincremental. |
| `client_id` | `INTEGER` | Obrigatório; chave estrangeira para `clients.id`. |
| `reading_date` | `TEXT` | Obrigatório; data do registro. |
| `stage` | `TEXT` | Obrigatório; deve corresponder a uma das etapas permitidas listadas abaixo. |
| `expected_kwh` | `REAL` | Obrigatório e maior que zero; geração estimada em kWh, calculada pelo backend a partir da potência do cliente e da etapa quando a leitura é registrada. |
| `actual_kwh` | `REAL` | Obrigatório e maior ou igual a zero; geração real em kWh. |
| `observations` | `TEXT` | Observações; padrão `''`. |
| `created_at` | `TEXT` | Data/hora de criação gerada pelo SQLite com `CURRENT_TIMESTAMP`. |

Etapas permitidas pelo `CHECK` da tabela:

- `Dia 1`, `Dia 2`, `Dia 3`, `Dia 4`, `Dia 5`, `Dia 6` e `Dia 7`
- `6 Meses`
- `1 Ano`

Não há restrição única por cliente/data/etapa: podem existir várias leituras para a mesma combinação. A aplicação inclui todas as leituras nas médias correspondentes, enquanto a contagem de dias considera cada etapa diária apenas uma vez.

## 5. Integridade, índices e configuração

- `PRAGMA foreign_keys = ON` ativa a verificação de chaves estrangeiras na conexão.
- `PRAGMA journal_mode = WAL` configura o modo de journal WAL do SQLite.
- `idx_readings_client` indexa `readings.client_id`, usado para consultas por cliente e relacionamento.
- `idx_readings_stage` indexa `readings.stage`, usado em consultas por etapa.
- Não há índice explícito para `reading_date` ou `created_at`.
- A API valida vários dados antes de gravar, mas o banco não possui `CHECK` de formato/calendário para `activation_date` ou `reading_date`. Datas são armazenadas como texto; o formato esperado pela aplicação é `YYYY-MM-DD`.

A estimativa armazenada em `readings.expected_kwh` é um snapshot do cálculo feito no registro. Alterações futuras na capacidade do cliente não recalculam leituras já existentes.

## 6. Inicialização e dados de demonstração

`initDatabase()` cria as tabelas e os índices usando `IF NOT EXISTS`. Se `clients` estiver vazia, insere quatro clientes de demonstração e suas leituras iniciais. As leituras desse conjunto são inseridas dentro de uma transação.

Consequências:

- Em uma instalação nova, o banco começa preenchido com dados de demonstração.
- Se houver pelo menos um cliente, a rotina não insere novamente esse conjunto.
- Na inicialização, se `clients.sale_date` ainda não existir, o backend adiciona a coluna com `ALTER TABLE`. Os clientes existentes recebem `NULL`, pois a data de venda real é desconhecida; nenhum dado é sobrescrito.
- A migração de `sale_date` é aditiva e idempotente, mas o projeto ainda não possui um mecanismo geral de versionamento de schema.
- Antes de reutilizar o código no ERP ou em produção, remova ou torne configurável o seed e adote migrações controladas.

## 7. Campos calculados que não são persistidos

Os seguintes dados são produzidos pela API/frontend e não correspondem a colunas:

- `efficiency` e `status` de cada leitura.
- Situação geral do cliente.
- Média de eficiência dos Dias 1–7 e eficiências de 6 meses e 1 ano.
- Datas calculadas do fim do ciclo de 7 dias, 6 meses e 1 ano.
- Status de prazo e quantidade de etapas diárias concluídas.

Assim, ao migrar dados, esses valores podem ser recalculados a partir das tabelas, respeitando as regras funcionais descritas em [funcionalidades.md](funcionalidades.md).
