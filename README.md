# Monitoramento Solar Fotovoltaico — Aplicação Web (React + Express + TypeScript + SQLite)

Aplicação web inicial para monitoramento pós-venda de usinas solares fotovoltaicas (ciclo inicial de **Dia 1 a Dia 7**, **6 Meses** e **1 Ano**), com cálculo automático de eficiência, detecção de alertas, agenda de prazos por cliente e painel individual focado em exceções.

## Estrutura do Projeto

```text
solar-monitoring-app/
├── backend/
│   ├── src/
│   │   ├── controllers/    # Adaptadores HTTP de clientes e leituras
│   │   ├── domain/         # Regras de eficiência, etapas, datas e resumos
│   │   ├── infra/          # SQLite e repositórios de persistência
│   │   ├── routes/         # Rotas Express por recurso
│   │   ├── app.ts          # Configuração do Express e composição das rotas
│   │   └── server.ts       # Inicialização do banco e servidor HTTP
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── DashboardTab.tsx     # KPIs de exceção, desempenho por cliente e distribuição
│   │   │   ├── ReadingsTab.tsx      # Registro tabular de leituras + filtros + alertas
│   │   │   └── SchedulesTab.tsx     # Cadastro de clientes, prazos e checklist automático
│   │   ├── types.ts
│   │   ├── App.tsx
│   │   ├── main.tsx
│   │   └── index.css
│   ├── index.html
│   ├── package.json
│   ├── postcss.config.cjs
│   ├── tailwind.config.cjs
│   ├── tsconfig.json
│   └── vite.config.ts
└── README.md
```

## Como rodar localmente

### 1. Backend (API + SQLite)
```bash
cd backend
npm install
npm run dev
```
O servidor iniciará em `http://localhost:4000` e criará automaticamente o arquivo `solar_monitoring.db` com dados iniciais de exemplo.

### 2. Frontend (React + Vite + TypeScript)
Em outro terminal:
```bash
cd frontend
npm install
npm run dev
```
Acesse `http://localhost:5173` no navegador.

## Documentação funcional

Consulte [docs/funcionalidades.md](docs/funcionalidades.md) para entender as telas, regras de negócio, API e pontos de atenção para uma futura integração com ERP. Para o esquema e o armazenamento, consulte [docs/banco-de-dados.md](docs/banco-de-dados.md).

## Desenvolvimento assistido por IA

O agente [Solar Monitoring Developer](.github/agents/solar-monitoring-developer.agent.md) reúne orientações de implementação, qualidade e atualização da documentação para este projeto.
