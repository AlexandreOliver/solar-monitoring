# Monitoramento Solar Fotovoltaico — Aplicação Web (React + Express + TypeScript + SQLite)

Aplicação web para monitoramento pós-venda de projetos solares (ciclo inicial de **Dia 1 a Dia 7**, **6 Meses** e **1 Ano**). O modelo acompanha **Cliente → Planta/Projeto → Inversor → Leituras**, calculando eficiência e alertas por inversor.

## Estrutura do Projeto

```text
solar-monitoring-app/
├── backend/
│   ├── src/
│   │   ├── controllers/    # Adaptadores HTTP por recurso
│   │   ├── domain/         # Regras, resumos e extração local de texto PDF
│   │   ├── infra/          # SQLite e repositórios de persistência
│   │   ├── routes/         # Rotas Express por recurso
│   │   ├── app.ts          # Configuração do Express e composição das rotas
│   │   └── server.ts       # Inicialização do banco e servidor HTTP
│   ├── package.json
│   └── tsconfig.json
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── DashboardTab.tsx     # KPIs e desempenho individual por inversor
│   │   │   ├── ReadingsTab.tsx      # Registro de leituras por inversor ativo
│   │   │   ├── SchedulesTab.tsx     # Listagem, edição e ativação de clientes/planta/inversores
│   │   │   └── PlantOnboardingForm.tsx # Cadastro combinado e importação de diagramas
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
O servidor iniciará em `http://localhost:4000` e, numa instalação nova, criará `backend/solar_monitoring.db` com dados fictícios de exemplo.

O backend requer uma versão Node.js compatível com `pdf-parse` (Node `>=20.16.0 <21` ou `>=22.3.0`).

Para apontar para outro arquivo de banco, configure `SOLAR_MONITORING_DB_PATH`. Bases legadas do protótipo não são apagadas automaticamente: veja a seção de transição segura em [docs/banco-de-dados.md](docs/banco-de-dados.md) antes de autorizar o reset de uma base que contenha somente dados demonstrativos.

### 2. Frontend (React + Vite + TypeScript)
Em outro terminal:
```bash
cd frontend
npm install
npm run dev
```
Acesse `http://localhost:5173` no navegador.

## Documentação funcional

Consulte [docs/funcionalidades.md](docs/funcionalidades.md) para entender as telas, regras de negócio, API e pontos de atenção para uma futura integração com ERP. Para o esquema, relacionamentos, seed e migração segura, consulte [docs/banco-de-dados.md](docs/banco-de-dados.md). As decisões de domínio estão em [docs/modelagem-clientes-plantas-inversores.md](docs/modelagem-clientes-plantas-inversores.md).

## Desenvolvimento assistido por IA

O agente [Solar Monitoring Developer](.github/agents/solar-monitoring-developer.agent.md) reúne orientações de implementação, qualidade e atualização da documentação para este projeto.
