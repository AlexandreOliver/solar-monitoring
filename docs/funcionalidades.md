# Documentação funcional — Monitoramento Solar

## 1. Objetivo e escopo

Aplicação de apoio ao pós-venda de projetos fotovoltaicos. O acompanhamento é feito por equipamento: um cliente pode ter várias plantas/projetos, uma planta pode ter vários inversores e cada leitura pertence a um inversor.

O ciclo acompanhado é composto por **Dia 1 a Dia 7**, **6 Meses** e **1 Ano**. As leituras são informadas por uma pessoa; o sistema não coleta dados diretamente do inversor.

## 2. Limites atuais

- Não há login, permissões, isolamento por empresa ou trilha de auditoria.
- Não há integração com ERP, inversores, e-mail ou notificações.
- Clientes, plantas, inversores e leituras podem ser cadastrados e editados; leituras e clientes podem ser excluídos. Não há exclusão individual de plantas ou inversores.
- Não há exclusão individual de plantas ou inversores. Inversores podem ser desativados sem apagar o histórico.
- CPF/CNPJ é validado no backend; a listagem retorna o documento mascarado, mas o sistema ainda não tem controle de acesso e não deve ser exposto publicamente.
- A agenda calcula e exibe datas e status; ela não cria tarefas nem envia lembretes.
- O Vite encaminha `/api` ao backend durante o desenvolvimento.

## 3. Funcionalidades da interface

### 3.1 Painel & Alertas

- KPIs de clientes, plantas, inversores ativos, alertas por leitura e marcos de 6 meses/1 ano pendentes.
- Lista agrupada por cliente, com uma linha resumida por planta; plantas com vários inversores não repetem o nome da planta em várias linhas.
- O resumo da planta mostra nome, capacidade e os nomes dos estados presentes nos seus inversores, sem repetir quantidades na linha resumida.
- Expandir uma planta mostra a tabela de inversores com fabricante, modelo, SN, potência, eficiência média dos Dias 1–7, eficiência dos marcos de 6 meses/1 ano e status individual.
- Não se calcula média de eficiência entre inversores nem se soma sua geração na apresentação resumida.
- Distribuição de leituras `OK`, `Atenção` e `Alerta Crítico`.
- Selecionar um inversor na tabela expandida abre a aba **Leituras**, filtrada para o cliente correspondente.
- Métricas sem dados são exibidas como `—`. Equipamentos diferentes não têm suas eficiências combinadas numa média de kWh.

### 3.2 Acompanhamentos

A nova aba **Acompanhamentos** lista inversores cuja situação técnica agregada seja `Atenção` ou `Alerta Crítico`. A abertura automática usa a mesma regra do status agregado: três ou mais leituras abaixo de 85% no ciclo diário mais recente geram Atenção; três ou mais abaixo de 50% geram Crítico. Uma leitura isolada não abre acompanhamento diário. Leituras semestrais continuam seguindo seus limites atuais. O sistema não duplica registros ativos para o mesmo inversor. Uma melhoria isolada em uma nova leitura não encerra o caso.

Cada acompanhamento permite consultar cliente, planta, inversor, SN, leituras recentes e histórico de ações. A equipe pode registrar data, tipo, descrição e resultado da ação:

- Limpeza
- Inspeção técnica
- Diagnóstico
- Contato com cliente
- Ajuste de configuração
- Reparo ou substituição
- Outra

Os resultados possíveis são `Resolvido`, `Em acompanhamento` e `Não resolvido`. `Resolvido` encerra o caso; os outros mantêm o acompanhamento ativo. Um caso resolvido pode ser reaberto explicitamente. Pela aba Acompanhamentos, a equipe também pode iniciar o próximo ciclo de leitura do inversor.

### 3.3 Ciclos de leitura

Ao ativar uma planta, cada inversor instalado promovido a ativo recebe dois ciclos: o **Ciclo 1 diário**, com sete leituras em intervalos de um dia, e um **ciclo semestral**, com duas leituras em intervalos de seis meses.

Leituras atrasadas podem ser registradas fora de ordem se a data de geração estiver dentro da janela diária do ciclo e for anterior a hoje. Dias sem leitura não são presumidos como realizados. Cada ciclo é concluído automaticamente quando todas as suas leituras previstas são registradas ou pode ser concluído pela equipe.

A equipe pode iniciar ciclos diários adicionais pelas abas Leituras ou Acompanhamentos. Um inversor pode manter simultaneamente um ciclo diário e um semestral abertos, mas não mais de um ciclo aberto do mesmo tipo. Ciclos podem ser encerrados manualmente antes de todas as leituras.

As etapas diárias pertencem ao ciclo selecionado e são calculadas pela data de geração: Dia 1 é o dia seguinte a `started_at`, até Dia 7 em `started_at + 7 dias`. A equipe pode lançar dias atrasados fora de ordem dentro dessa janela, sem escolher o número do dia. Datas fora da janela são rejeitadas com orientação para iniciar/selecionar o ciclo correto. No ciclo semestral, os passos vencem em `started_at + 6 meses` e `started_at + 12 meses`, apresentados como `6 Meses` e `1 Ano`. O segundo marco representa outro intervalo de seis meses, não o total de doze meses de geração. Uma leitura por ciclo e passo é permitida.

### 3.2 Leituras

O formulário lista apenas inversores `active`. Para uma leitura diária, informa inversor, ciclo, data da geração, geração real (kWh) e observação opcional; o backend atribui automaticamente o Dia 1–7 com base na data e no início do ciclo. Para uma leitura semestral, seleciona o marco disponível (`6 Meses` ou `1 Ano`) do ciclo semestral aberto. A geração esperada usa a potência DC individual do inversor e é calculada novamente pelo backend; o valor exibido no formulário é apenas uma prévia. A data precisa ser posterior à ativação: o dia da vistoria não aceita leitura, mesmo que o inversor tenha sido ligado durante parte daquele dia.

Leituras `Dia 1` a `Dia 7` devem registrar a geração de um dia completo anterior a hoje. O formulário sugere ontem e não permite hoje nem datas futuras; datas históricas dentro da janela do ciclo podem ser usadas para recuperar etapas atrasadas, inclusive fora de ordem. Os marcos semestrais mantêm a regra de criação existente e não recebem esse limite diário. Cada leitura semestral avalia apenas os seis meses de seu próprio intervalo, com geração esperada de 180 dias. Ao editar qualquer leitura, é possível corrigir datas históricas, mas não salvar uma data de hoje ou futura.

O histórico exibe cliente, planta, inversor/SN, etapa, esperado, real, eficiência, status e observações. Pode ser filtrado por cliente, etapa e status. A etapa exibida é derivada do ciclo e passo. Uma combinação ciclo + passo aceita somente uma leitura; o banco rejeita duplicatas.

### 3.3 Cronograma de Leituras

A agenda mostra as etapas ainda sem leitura nos ciclos abertos de inversores ativos, agrupadas como **Atrasadas**, **Hoje**, **Amanhã** e **Próximas**. Cada linha informa data prevista, etapa, cliente/planta e inversor/SN. Inclui Dias 1–7 e os dois passos do ciclo semestral. Leituras já cadastradas deixam de aparecer como pendentes; etapas ausentes não são preenchidas automaticamente.

No ciclo diário inicial, Dia 1 é o dia seguinte à ativação e Dia 7 é a ativação + 7 dias; nos ciclos adicionais, os prazos usam `started_at`. Como a equipe só pode registrar um dia completo depois que ele termina, a data para lançar cada etapa diária é o dia seguinte à data da geração. A agenda exibe ambas: **Data da geração** e **Data para lançar**; os grupos atrasada/hoje/amanhã usam a data para lançar. No ciclo semestral, os passos vencem seis e doze meses após o `started_at` do ciclo (que começa na ativação); cada passo mede somente seis meses. A agenda é calculada a partir dos cadastros e leituras, não cria tarefas persistidas nem envia lembretes.

### 3.4 Clientes, plantas e inversores

Na seção de lista, os clientes começam recolhidos e mostram apenas nome, documento mascarado, quantidade de plantas/inversores e capacidade total. Ao expandir um cliente, aparecem suas plantas; cada planta pode ser expandida separadamente para exibir os inversores. Os formulários de edição continuam disponíveis nos respectivos níveis.

A aba possui uma pesquisa por nome ou CPF/CNPJ. O texto é enviado ao backend após uma pequena espera enquanto o usuário digita; nome aceita correspondência parcial e CPF/CNPJ aceita dígitos com pontuação ou sem ela. A pesquisa não altera os dados nem expõe o documento completo. Uma busca vazia restaura a lista completa. Quando não há correspondências, a interface informa que nenhum cliente foi encontrado.

O cadastro foi unificado em um formulário: escolha um cliente existente ou informe um cliente novo, a planta e os inversores juntos. Também é possível escolher uma planta existente para acrescentar inversores. É possível adicionar vários inversores manualmente ou importar um diagrama PDF para preencher sugestões de fabricante, modelo e potência DC. A prévia fica editável; o cadastro só é gravado depois da confirmação.

O importador processa um arquivo por vez no backend local, em memória, com limite de 10 MB. O PDF não é guardado nem enviado a serviços externos. A primeira versão lê PDFs com texto pesquisável; se não houver texto, informa que os dados devem ser preenchidos manualmente. OCR não está incluído.

O nome do cliente encontrado no diagrama é apenas uma sugestão para um cliente novo. CPF/CNPJ, nome da planta, data da venda e SN são informados ou revisados manualmente. A potência DC é preenchida apenas quando o texto fornece capacidade de arranjo que possa ser associada sem ambiguidade aos inversores; a potência AC nominal do inversor não é usada como substituta. Se não for possível identificar a potência DC, o campo fica vazio e precisa ser preenchido antes de salvar aquele inversor. Inversores novos começam como planejados, podendo conter SN; a instalação e a ativação continuam nos fluxos existentes.

Cliente novo, planta e todos os inversores enviados pelo formulário são gravados em uma transação. Se uma validação ou unicidade falhar, nenhum dos registros daquela operação fica salvo. Para clientes existentes, somente a nova planta e seus inversores são criados. Ao adicionar inversores a uma planta existente, apenas os novos equipamentos são incluídos, também em uma transação.

**Cliente**: nome/razão social e CPF ou CNPJ válido. CPF é normalizado para dígitos; CNPJ é normalizado para letras maiúsculas e dígitos, permitindo o formato alfanumérico. A listagem apresenta somente os dois últimos caracteres do documento.

**Planta/projeto**: associada a um cliente; tem nome funcional (por exemplo, `Residência`, `Açaíteria`), data de venda e uma data de ativação opcional. O nome da planta é único apenas dentro daquele cliente.

**Inversor**: associado a uma planta; exige fabricante, modelo e capacidade DC em kWp. O status inicial pode ser `Planejado` ou `Instalado`. Número de série é opcional enquanto planejado e obrigatório ao instalar. Fabricante + SN não pode repetir, sem diferença entre maiúsculas e minúsculas.

Quando a vistoria/liberação ocorrer, registrar a data de ativação da planta. Isso ativa automaticamente os inversores já instalados. Inversores planejados não são ativados automaticamente. Um inversor instalado em uma planta já ativa precisa ser ativado explicitamente. Somente inversores ativos recebem leituras. Um equipamento pode ser desativado, preservando suas leituras históricas.

Os cadastros podem ser editados na tela **Clientes & Prazos**:

- Cliente: nome e CPF/CNPJ. Para manter tipo e documento atuais, deixe o campo de novo documento em branco; para mudar o tipo, informe também um novo documento válido. O documento completo não é exposto na listagem.
- Planta: nome, data de venda e, se já ativada, data de ativação. A data de ativação não pode ser removida, anteceder a venda nem coincidir com ou ser posterior a uma leitura já registrada.
- Inversor: fabricante, modelo, SN e potência DC. O estado e a planta do inversor são alterados pelos fluxos próprios, não pelo formulário de edição. Alterações de potência não recalculam snapshots de leituras antigas.
- Leitura: data, etapa, geração real e observações. A data precisa ser posterior à ativação; nem a criação nem a edição aceitam o próprio dia da vistoria. Etapas diárias novas exigem uma data anterior a hoje; edição de qualquer etapa também só aceita data passada. Ao mudar ciclo ou passo, a expectativa é recalculada pela potência atual do inversor e pelo intervalo; nos demais casos, o snapshot de expectativa é preservado. Um passo não pode duplicar outra leitura no mesmo ciclo.

Excluir um cliente também remove plantas, inversores e leituras associados (cascata do banco). A interface pede confirmação antes da exclusão.

## 4. Regras de negócio

### 4.1 Estimativa, eficiência e status

```text
geração mensal estimada = potência DC do inversor (kWp) × 114 kWh
geração diária estimada = geração mensal estimada / 30
Dia 1 a Dia 7 = geração diária estimada
cada leitura semestral (6 Meses e 1 Ano) = geração mensal estimada × 6
eficiência = geração real / geração esperada
```

`expected_kwh` é salvo na leitura como snapshot. Alterações posteriores na potência não mudam as leituras existentes. O backend não aceita geração esperada enviada pelo frontend.

| Eficiência | Status |
| --- | --- |
| `>= 0.85` (>= 85%) | `OK` |
| `>= 0.70` e `< 0.85` | `Atenção` |
| `< 0.70` | `Alerta Crítico` |

Essas faixas classificam cada leitura individual e permanecem visíveis no histórico. O status agregado do inversor considera somente o ciclo diário mais recente: três ou mais das sete leituras com eficiência abaixo de 85% geram `Acompanhar`; três ou mais abaixo de 50% geram `Verificar Usina`, que prevalece sobre Atenção. Leituras de ciclos diários diferentes não são combinadas. Os marcos semestrais continuam usando as faixas individuais atuais para o status agregado. Uma planta ou cliente agrega o status dos equipamentos sem somar ou tirar média da geração de inversores diferentes.

### 4.2 Estados dos equipamentos

| Estado persistido | Significado e regras |
| --- | --- |
| `planned` | Planejado; pode ainda não ter SN e não aceita leituras. |
| `installed` | Instalado/aguardando vistoria; exige fabricante, modelo e SN; não aceita leituras. |
| `active` | Ativo; SN e data de ativação da planta são obrigatórios; pode receber leituras. |
| `decommissioned` | Desativado; sem novas leituras e com histórico preservado. |

Transições suportadas: `planned → installed → active → decommissioned`; `installed → decommissioned` também é permitido. `decommissioned` é terminal. Ativar a planta muda automaticamente seus inversores `installed` para `active`.

### 4.3 Datas e marcos

- A data de ativação não pode anteceder a data de venda.
- Leituras precisam ser datas válidas no formato `YYYY-MM-DD` e posteriores à ativação. A data de ativação/vistoria não aceita leitura.
- No Ciclo 1, Dia 1 vence no dia seguinte à ativação e Dia 7 em ativação + 7 dias; nos ciclos adicionais, os prazos usam `started_at` do ciclo.
- Uma etapa diária pode ser registrada para qualquer data anterior a hoje que esteja na janela do ciclo selecionado (e posterior à ativação), permitindo lançar dias atrasados sem comparar um dia parcial. A data de ação da agenda para cada Dia 1–7 é um dia após sua data de geração.
- Na criação de `6 Meses` e `1 Ano`, não se aplica o limite de data passada das leituras diárias. Na edição, qualquer etapa só aceita uma data anterior a hoje.
- Os passos semestrais são calculados a partir do início do ciclo: primeiro em seis meses e segundo em doze meses. Ambos avaliam um intervalo de seis meses (180 dias de expectativa). As datas são calculadas em UTC e ajustadas para o último dia do mês quando o dia original não existe no mês resultante.
- Cada marco fica `Concluído` se houver leitura naquela etapa; sem leitura, fica `Pendente Hoje` quando a data atual alcança o marco, ou `Aguardando Prazo` antes disso.
- Uma combinação ciclo + passo só pode ser registrada uma vez; os rótulos derivados podem se repetir em ciclos diferentes.
- A agenda separa etapas ausentes vencidas, previstas para hoje, amanhã ou datas futuras. Exibe todas as lacunas vencidas, sem presumir que uma etapa foi feita porque outra posterior tem leitura.

## 5. API HTTP

Prefixo: `/api`. Respostas em JSON.

| Método e caminho | Finalidade |
| --- | --- |
| `GET /api/health` | Verificar disponibilidade. |
| `GET /api/clients?q=<texto>` | Pesquisar clientes por nome ou CPF/CNPJ com plantas, inversores e resumos; `q` é opcional e o documento permanece mascarado. |
| `POST /api/clients` | Criar cliente com `name`, `document_type` (`CPF`/`CNPJ`) e `document_number`. |
| `POST /api/plant-onboardings` | Criar uma planta com vários inversores para cliente existente/novo ou acrescentar inversores a uma planta existente; gravação transacional. |
| `POST /api/diagram-import/preview` | Receber um corpo `application/pdf` (até 10 MB) e extrair sugestões sem gravar dados ou reter o arquivo. |
| `PUT /api/clients/:id` | Editar nome e CPF/CNPJ; `document_number` vazio mantém o documento atual. |
| `DELETE /api/clients/:id` | Excluir cliente e a hierarquia relacionada. |
| `GET /api/plants` | Listar plantas. |
| `POST /api/plants` | Criar planta com `client_id`, `name` e `sale_date`. |
| `PUT /api/plants/:id` | Editar nome, data de venda e, se já ativada, data de ativação; a ativação deve continuar compatível com leituras existentes. |
| `PATCH /api/plants/:id/activate` | Ativar planta com `activation_date`; ativa inversores instalados. |
| `GET /api/inverters` | Listar inversores. |
| `POST /api/inverters` | Criar inversor com `plant_id`, fabricante, modelo, `dc_capacity_kwp`, status inicial e SN condicional ao status. |
| `PUT /api/inverters/:id` | Editar fabricante, modelo, SN e potência sem alterar planta ou estado. |
| `PATCH /api/inverters/:id/status` | Atualizar status; envia `status` e, ao instalar, `serial_number`. |
| `GET /api/readings` | Listar leituras com eficiência e status calculados. |
| `GET /api/readings/schedule` | Listar etapas pendentes de inversores ativos, agrupáveis por status e data prevista. |
| `POST /api/readings` | Criar leitura com inversor, data, geração real e observações; para leituras diárias, informar `cycle_id` opcionalmente e omitir `stage`/`cycle_step` para o backend inferir o passo pela data. Para leituras semestrais, enviar `stage` (`6 Meses` ou `1 Ano`); o backend usa o ciclo semestral aberto. A resposta inclui o `stage` derivado, `cycle_id`, `cycle_step` e `schedule_type`. |
| `PUT /api/readings/:id` | Editar data, etapa, geração real e observações; aceita somente datas anteriores a hoje e respeita ativação e unicidade de ciclo + passo. A expectativa é preservada se o ciclo/passo não mudar e recalculada ao mover a leitura. |
| `DELETE /api/readings/:id` | Excluir leitura. |
| `GET /api/followups?q=&status=&situation=` | Listar acompanhamentos por texto, estado e situação técnica. |
| `GET /api/followups/:id` | Consultar acompanhamento, leituras recentes e histórico de ações. |
| `POST /api/followups/:id/actions` | Registrar uma ação com data, tipo, descrição e resultado. |
| `PATCH /api/followups/:id/status` | Resolver, reabrir ou colocar um caso em acompanhamento. |
| `GET /api/reading-cycles?inverterId=&status=&scheduleType=` | Listar ciclos por inversor, estado e tipo de programação (`daily` ou `semiannual`). |
| `POST /api/reading-cycles` | Iniciar um ciclo para inversor ativo; `schedule_type` escolhe a programação diária (1 dia × 7 leituras, padrão) ou semestral (6 meses × 2 leituras). |
| `PATCH /api/reading-cycles/:id/complete` | Concluir um ciclo aberto. |
`GET /api/readings` aceita `clientId`, `stage` e `status`; `ALL` desativa o filtro correspondente. Erros de validação retornam `400`, entidades ausentes `404`, conflitos de unicidade/estado `409` e falhas inesperadas `500`.

Para registrar uma leitura diária, `stage` e `cycle_step` podem ser omitidos: o backend usa o ciclo diário aberto do inversor ou o `cycle_id` informado, calcula o passo pela data de geração e devolve a etapa atribuída. A data deve corresponder a um dos sete dias do ciclo. `cycle_day` continua aceito como campo legado de entrada e saída para compatibilidade. Leituras `6 Meses`/`1 Ano` são passos do ciclo semestral, usam `stage` como identificador de entrada e recebem a mesma expectativa de seis meses cada.

O endpoint de cadastro aceita um dos modos abaixo:

```json
{
  "mode": "new_plant",
  "client": { "mode": "existing", "client_id": 1 },
  "plant": { "name": "Residência", "sale_date": "2026-12-01" },
  "inverters": [
    {
      "manufacturer": "SOFAR",
      "model": "3,3KTL2-G3",
      "serial_number": "",
      "dc_capacity_kwp": 3.15,
      "status": "planned"
    }
  ]
}
```

Para acrescentar equipamentos a uma planta já cadastrada, envie `mode: "existing_plant"`, `plant_id` e a lista `inverters`. Um cliente novo usa `client.mode: "new"` com nome, tipo e documento.

## 6. Arquitetura e pontos de entrada

- Frontend: React + TypeScript + Vite. `frontend/src/App.tsx` coordena abas, estado e chamadas HTTP; `frontend/src/components/` implementa cada tela e o formulário combinado.
- Backend: Express + TypeScript. `backend/src/app.ts` compõe as rotas; `backend/src/server.ts` inicializa o banco e inicia o servidor.
- Rotas HTTP: `backend/src/routes/`; controladores/adaptadores HTTP: `backend/src/controllers/`.
- Extração de texto dos diagramas: `backend/src/domain/diagram-import.ts`; a interpretação de campos não escreve no banco.
- Regras de documento, estágios, geração e resumo por inversor: `backend/src/domain/monitoring.ts`.
- Persistência: `backend/src/infra/database.ts` contém conexão, schema e seed; `backend/src/infra/repositories/` contém as consultas parametrizadas.
- O contrato do frontend está em `frontend/src/types.ts`. Tipos ainda são mantidos separadamente; não há geração automática de cliente.

## 7. Integração futura com ERP

Usar os IDs internos como chaves das relações. Mapear identificadores externos por integração definida pelo ERP; não usar CPF/CNPJ, nome de planta ou SN como chave estrangeira. Em ambiente integrado, exigir autenticação/autorização, isolamento de dados, auditoria, política de retenção e proteção de dados pessoais. SQLite e o seed são apropriados ao protótipo, não uma implantação multiusuário de produção.
