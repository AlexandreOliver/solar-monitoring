# Modelagem de clientes, plantas e inversores

## Objetivo

Separar a geração e o acompanhamento por equipamento físico para produzir estatísticas confiáveis e identificar baixa geração antes que resulte em compensação financeira. Este documento registra as decisões do domínio e serve de referência para a implementação e futura integração com ERP.

## Hierarquia

```text
Cliente 1 ── N Plantas/Projetos 1 ── N Inversores 1 ── N Leituras
```

Um cliente pode contratar projetos distintos, como `Residência`, `Açaíteria` e `Açougue`. Cada planta pode conter vários inversores; cada leitura pertence a um único inversor.

## Dados mínimos

### Cliente (`clients`)

- `id`: chave interna usada pelos relacionamentos.
- `name`: nome ou razão social.
- `document_type`: `CPF` ou `CNPJ`.
- `document_number`: CPF normalizado com dígitos ou CNPJ normalizado com letras maiúsculas e dígitos; único por tipo.
- `created_at`.

Validar o dígito verificador do CPF/CNPJ (incluindo o formato alfanumérico de CNPJ). Não usar documento como chave primária. A API já retorna o documento mascarado; como ainda não há autenticação/autorização, não expor o protótipo publicamente.

### Planta/projeto (`plants`)

- `id`, `client_id` (FK) e `name`: rótulo legível dentro do cliente, por exemplo `Residência` ou `Açougue`.
- `sale_date`: data de venda do projeto.
- `activation_date`: inicialmente vazia; preenchida quando a vistoria/liberação da concessionária permitir ligar o sistema.
- `created_at`.

O nome é descritivo e não é identificador global. O ID interno permanece estável; se o ERP fornecer um código de projeto, mapeá-lo separadamente.

### Inversor (`inverters`)

- `id` e `plant_id` (FK).
- `manufacturer`, `model` e `serial_number` (SN).
- `dc_capacity_kwp`: potência dos módulos fotovoltaicos atribuída a este inversor.
- `status`: `planned`, `installed`, `active` ou `decommissioned`.
- `created_at`.

Aplicar `UNIQUE(manufacturer, serial_number)`, sem diferenciar caixa. Um inversor planejado pode ainda não ter SN. Ao passar para `installed` (instalado, aguardando vistoria), fabricante, modelo e SN são obrigatórios. `active` só é permitido se a planta tiver `activation_date`.

### Leitura (`readings`)

- `id`, `inverter_id` (FK), `reading_date`, `cycle_id` (FK), `cycle_step`.
- `expected_kwh`: expectativa calculada pelo backend e guardada como snapshot.
- `actual_kwh`, `observations` e `created_at`.

`stage` não é armazenado: a API deriva rótulos como `Dia 1`, `6 Meses` e `1 Ano` do ciclo e passo. A unicidade é aplicada por ciclo + passo, permitindo repetir os mesmos rótulos em ciclos distintos.

### Ciclo de leitura (`reading_cycles`)

- `id`, `inverter_id` (FK), `cycle_number`, `cycle_type`, `started_at`, `status`.
- `schedule_type`: `daily` ou `semiannual`.
- `interval_value`, `interval_unit` e `reading_count`: configuração do cronograma capturada no ciclo.

Um inversor pode ter um ciclo aberto de cada tipo. O diário prevê sete leituras com intervalo de um dia; o semestral prevê duas leituras com intervalo de seis meses, vencendo aos seis e doze meses do início. Cada leitura semestral avalia apenas os seis meses do próprio intervalo.

`expected_kwh` usa a potência individual (`dc_capacity_kwp`): mês = `kWp × 114`; cada leitura diária = mês ÷ 30; cada leitura semestral = mês × 6 (180 dias estimados). Leituras antigas não são recalculadas se a potência do inversor mudar.

## Regras de operação

- Datas de venda e ativação pertencem à planta; inversores da mesma planta compartilham `activation_date`.
- Só inversores com status `active` podem receber leituras.
- `reading_date` deve ser posterior à data de ativação da planta; o dia da vistoria não aceita leitura. No Ciclo 1, Dia 1 é previsto para o dia seguinte à ativação e Dia 7 para sete dias depois; nos ciclos adicionais, os prazos usam a data inicial do ciclo.
- Novas leituras diárias aceitam datas anteriores a hoje dentro da janela de sete dias do ciclo, inclusive fora de ordem; edição de qualquer etapa também exige data passada. Os marcos semestrais mantêm a regra de criação atual.
- O cronograma é calculado a partir das etapas já registradas e apresenta separadamente as atrasadas, previstas para hoje, amanhã e datas futuras. Não se criam leituras para etapas ausentes.
- Para Dias 1–7, a agenda separa a data completa de geração da data de ação (dia seguinte), usando a data de ação para classificar hoje, amanhã e atraso.
- Ativar uma planta após a vistoria promove para `active` os inversores já instalados. Inversores adicionados depois continuam sem leituras até serem ativados explicitamente.
- Etapas e situação são avaliadas individualmente por inversor; painéis podem agregar por planta/cliente, mas não devem calcular uma média de eficiência somando gerações de inversores diferentes.
- Ao substituir um equipamento, cadastrar um inversor com novo SN e desativar/decommissionar o anterior; manter leituras históricas ligadas ao equipamento original.

## Banco e transição

SQLite continua adequado ao protótipo. PostgreSQL pode ser avaliado quando a aplicação for multiusuário ou integrada centralmente ao ERP; a estrutura relacional e os IDs internos continuam aplicáveis.

Os registros atuais do protótipo são dados de demonstração e podem ser descartados. A base vazia recebe um seed fictício com cliente multi-planta e planta multi-inversor. A migração da versão 1 remove a leitura Dia 1 que coincida com a vistoria e desloca as etapas diárias seguintes para manter o ciclo começando no dia seguinte, sem alterar as medições restantes. A versão 5 substitui a etapa persistida por ciclo + passo e converte as leituras diárias e os marcos históricos nos ciclos configurados, preservando medições e snapshots. O modelo legado não contém dados suficientes para uma migração confiável; o reset exige uma variável de ambiente explícita, reconhecimento do schema legado e confirmação de que o banco é descartável. Nunca executar descarte automático em uma base que possa conter dados reais.

## Integração futura com ERP

- Manter IDs internos como chaves das relações.
- Não usar nome da planta, CPF/CNPJ ou SN como chave estrangeira.
- Mapear identificadores do ERP em campos externos ou tabela de integração quando o contrato do ERP estiver definido.
- CPF/CNPJ é dado pessoal; a integração deve aplicar autorização, mascaramento e trilha de acesso adequados.
