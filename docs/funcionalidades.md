# Documentação funcional — Monitoramento Solar

## 1. Objetivo e escopo

Aplicação de apoio ao pós-venda de usinas fotovoltaicas. Permite cadastrar clientes/usinas, registrar a geração informada para marcos de acompanhamento e visualizar eficiência, alertas e prazos.

O ciclo acompanhado é composto por **Dia 1 a Dia 7**, **6 Meses** e **1 Ano**. O sistema não coleta dados diretamente do inversor: as leituras são inseridas por uma pessoa.

## 2. Perfis e limites atuais

- Não há login, usuários, permissões ou separação de dados por empresa.
- Não há integração com ERP, inversores, e-mail ou notificações.
- Não há edição de clientes ou leituras; os registros podem ser criados ou excluídos.
- A agenda calcula e exibe datas e status. Não cria tarefas nem envia lembretes.
- A API e o frontend estão no mesmo fluxo de uso, com o Vite encaminhando `/api` para o backend durante o desenvolvimento.

## 3. Funcionalidades da interface

### 3.1 Painel & Alertas

Apresenta:

- Quantidade de clientes/usinas cadastrados (o rótulo visual diz “Clientes Ativos”, mas não existe campo de ativação/inativação).
- Quantidade de clientes com situação geral `Acompanhar` ou `Verificar Usina`.
- Contagem de leituras `OK`, `Atenção` e `Alerta Crítico`, além de sua distribuição percentual.
- Quantidade de marcos de 6 meses e 1 ano que estão `Pendente Hoje`.
- Tabela por cliente com potência, eficiência média dos registros dos Dias 1–7, eficiência dos marcos de 6 meses e 1 ano e situação geral.

Selecionar um cliente na tabela abre a tela **Leituras** já filtrada para ele. Eficiências sem dados são exibidas como `—`.

### 3.2 Leituras

Permite registrar uma leitura com cliente, data, etapa, geração real (kWh) e observação opcional. A geração esperada é calculada automaticamente usando a potência cadastrada da usina e a etapa selecionada; o formulário mostra esse valor estimado e a eficiência prevista. Após salvar, o histórico é atualizado.

O histórico exibe os valores e o status calculado. Pode ser filtrado por cliente, etapa e status; uma leitura também pode ser excluída. Não há edição de leitura nem impedimento de registrar mais de uma leitura para o mesmo cliente, data ou etapa.

### 3.3 Clientes & Prazos

Permite cadastrar uma usina com nome do cliente, data da venda, potência (kWp), data de ativação, modelo do inversor (opcional) e observações (opcionais). Data da venda é obrigatória para novos cadastros; registros antigos sem essa informação são exibidos sem data. O nome precisa ser único segundo a restrição do banco.

A tabela de agenda mostra as datas de venda e ativação, as datas calculadas para fim do ciclo de 7 dias, 6 meses e 1 ano; quantos dos sete marcos diários têm ao menos uma leitura; e o status dos marcos de 6 meses e 1 ano. É possível excluir uma usina; as leituras vinculadas também são excluídas pelo banco.

## 4. Regras de negócio

### 4.1 Eficiência e status da leitura

```text
eficiência = geração real (kWh) / geração esperada (kWh)
```

O backend calcula a geração esperada com base em `capacity_kwp`, sem aceitar um valor informado pelo formulário:

```text
geração mensal estimada = capacity_kwp × 114 kWh
geração diária estimada = geração mensal estimada / 30
etapa Dia 1 a Dia 7 = geração diária estimada
etapa 6 Meses = geração mensal estimada × 6
etapa 1 Ano = geração mensal estimada × 12
```

O cálculo é armazenado em `readings.expected_kwh` ao registrar a leitura. Leituras antigas não são recalculadas; cada registro preserva a estimativa usada no momento em que foi criado.

O frontend apresenta a eficiência como percentual; a API retorna `efficiency` como proporção (por exemplo, `0.85` representa `85%`).

| Eficiência | Status |
| --- | --- |
| `>= 0.85` (>= 85%) | `OK` |
| `>= 0.70` e `< 0.85` | `Atenção` |
| `< 0.70` | `Alerta Crítico` |

A geração esperada deve ser maior que zero e a geração real deve ser zero ou maior.

### 4.2 Situação geral do cliente

Calculada a partir das leituras existentes, nesta ordem de precedência:

1. Pelo menos uma leitura crítica: `Verificar Usina`.
2. Caso contrário, pelo menos uma leitura em atenção: `Acompanhar`.
3. Caso contrário, havendo leitura: `Normal`.
4. Sem leituras: `Sem Leituras`.

Uma leitura crítica prevalece mesmo se as demais forem `OK`.

### 4.3 Datas e conclusão dos marcos

- Fim do ciclo inicial: data de ativação + 6 dias.
- Marco de 6 meses: data de ativação + 6 meses, calculados em UTC.
- Marco de 1 ano: data de ativação + 12 meses, calculados em UTC.
- Se o dia da data original não existir no mês resultante, o cálculo atual do JavaScript transborda para os dias do mês seguinte; ele não ajusta para o último dia do mês.
- O marco de 6 meses ou 1 ano fica `Concluído` se houver pelo menos uma leitura naquela etapa, independentemente da data da leitura.
- Sem leitura, fica `Pendente Hoje` quando a data atual for igual ou posterior à data do marco; antes disso, `Aguardando Prazo`.
- Dias concluídos conta os nomes de etapas distintas entre `Dia 1` e `Dia 7` que possuam leitura. Leituras repetidas da mesma etapa contam como um único dia nesse indicador.
- As médias de eficiência incluem todos os registros da etapa/período correspondente. Duplicatas não são removidas da média.

As datas usam formato `YYYY-MM-DD`. Para comparar com os prazos, o backend usa a data atual em UTC (`toISOString`). A validação da API confere o formato da data, mas não valida se o dia existe no calendário.

## 5. Dados persistidos

Banco SQLite `solar_monitoring.db`, inicializado pelo backend:

### `clients`

- `id`: identificador.
- `name`: nome único e obrigatório.
- `sale_date`: data da venda (`YYYY-MM-DD`); obrigatória ao criar novos clientes. Clientes existentes antes da migração ficam com `NULL` até que a informação seja conhecida.
- `capacity_kwp`: potência positiva em kWp.
- `activation_date`: data de ativação.
- `inverter_model`, `notes`: texto opcional (armazenado como string vazia quando não informado).
- `created_at`: data/hora de criação gerada pelo SQLite.

### `readings`

- `id`: identificador.
- `client_id`: referência a `clients`; exclusão do cliente remove suas leituras (`ON DELETE CASCADE`).
- `reading_date`, `stage`: data e etapa do acompanhamento.
- `expected_kwh`: valor maior que zero; `actual_kwh`: valor zero ou maior.
- `observations`: observação opcional.
- `created_at`: data/hora de criação gerada pelo SQLite.

As etapas permitidas são `Dia 1`, `Dia 2`, `Dia 3`, `Dia 4`, `Dia 5`, `Dia 6`, `Dia 7`, `6 Meses` e `1 Ano`. Quando a tabela de clientes está vazia, a inicialização insere dados de demonstração e leituras; isso deve ser considerado antes de reutilizar essa inicialização em um ambiente real.

## 6. API HTTP

Prefixo: `/api`. Respostas em JSON.

| Método e caminho | Finalidade | Resultado principal |
| --- | --- | --- |
| `GET /api/health` | Verificar disponibilidade da API | `{ "status": "ok", "timestamp": "..." }` |
| `GET /api/clients` | Listar clientes com métricas, datas e status calculados | Lista de resumos de cliente |
| `POST /api/clients` | Cadastrar cliente | `201` e cliente criado |
| `DELETE /api/clients/:id` | Excluir cliente e leituras relacionadas | `{ "deleted": true }` |
| `GET /api/readings` | Listar leituras com nome do cliente, eficiência e status | Lista ordenada por data e ID decrescentes |
| `POST /api/readings` | Registrar leitura | `201` e leitura com eficiência/status |
| `DELETE /api/readings/:id` | Excluir leitura | `{ "deleted": true }` |

`GET /api/readings` aceita os filtros opcionais `clientId`, `stage` e `status`. O valor `ALL` desativa o filtro correspondente. O filtro `status` é aplicado após buscar os registros no backend.

Validações de cadastro/leitura retornam status HTTP `400` para dados inválidos, `404` para cliente ou registro inexistente quando aplicável e `409` para nome de cliente duplicado. `POST /api/clients` requer `sale_date` no corpo da requisição, como data `YYYY-MM-DD`. Erros inesperados de consulta/gravação retornam `500`.

`POST /api/readings` recebe cliente, data, etapa, geração real e observação opcional. `expected_kwh` não precisa ser enviado: o backend busca `capacity_kwp` do cliente e calcula a estimativa automaticamente de acordo com a etapa.

## 7. Arquitetura e pontos de entrada

- Frontend: React + TypeScript + Vite. `frontend/src/App.tsx` coordena abas, estado e chamadas HTTP; `frontend/src/components/` implementa cada tela.
- Backend: Express + TypeScript. `backend/src/app.ts` configura o Express; `backend/src/server.ts` inicializa o banco e inicia o servidor.
- Rotas HTTP: `backend/src/routes/`; adaptadores de requisição/resposta: `backend/src/controllers/`.
- Regras de domínio e cálculos de eficiência, prazos e resumo: `backend/src/domain/monitoring.ts`.
- Persistência: SQLite com `better-sqlite3`; conexão, schema e dados de demonstração ficam em `backend/src/infra/database.ts`, e consultas SQL ficam em `backend/src/infra/repositories/`.
- Tipos compartilhados pelo frontend: `frontend/src/types.ts`. O backend define seus tipos localmente; não há contrato compartilhado ou geração automática de cliente API.
- No modo desenvolvimento, `frontend/vite.config.ts` encaminha `/api` para `http://localhost:4000`.

## 8. Considerações para futura integração ao ERP

Esta aplicação serve como referência de fluxo e regras, não como módulo pronto para produção. Na migração, avaliar:

1. Mapear `clients` para o cadastro de clientes/instalações já existente no ERP, evitando duplicar entidades e definindo o identificador de relacionamento.
2. Preservar as regras de eficiência e limiares, mas confirmar com a área de negócio que os limites e a precedência de status são os desejados.
3. Definir se uma etapa pode ter vários registros e como selecionar ou agregar leituras para o painel e a conclusão de prazos.
4. Substituir o seed de demonstração e SQLite pela persistência e estratégia de migração do ERP.
5. Incluir autenticação, autorização, isolamento por empresa/unidade, trilha de auditoria e tratamento de exclusões conforme as regras do ERP.
6. Definir notificações/tarefas de prazo como funcionalidade separada: hoje a agenda apenas calcula e apresenta os status.
7. Validar formato, fuso horário e política de datas dos marcos, sobretudo ao integrar dados de outras regiões ou sistemas.
