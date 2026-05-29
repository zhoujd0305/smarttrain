# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

前滩31智能培训平台 (SmartTrain AI Platform) — a full-stack enterprise training management system. React 19 frontend with an Express/TypeScript backend, PostgreSQL database, and integrations with multiple LLM providers (Gemini, DeepSeek, Aliyun DashScope).

## Tech Stack

- **Frontend**: React 19, TypeScript, Tailwind CSS, Vite, MUI 7
- **Backend**: Node.js, Express 5, TypeScript, Sequelize ORM
- **Database**: PostgreSQL
- **File Storage**: Local `uploads/` directory + MinIO (S3-compatible)
- **Real-time**: Socket.io (shares backend HTTPS port)
- **Process Management**: PM2 in cluster mode

## Development Commands

### Frontend (repository root)

```bash
npm install
npm run dev          # Vite dev server on https://localhost:8920
npm run build        # Production build to dist/
npm run preview      # Preview production build
```

### Backend (`backend/` directory)

```bash
cd backend
npm install
npm run dev          # ts-node-dev with hot reload on https://localhost:8921
npm run build        # Compile TypeScript to dist/
npm start            # Run compiled dist/app.js
npm test             # Run Jest tests (ts-jest, node environment)
npm run test:reaction # Run a single test file
npm run start:pm2    # Start with PM2 (cluster mode)
```

### Database Setup

```bash
# Create PostgreSQL database and tables
psql -U postgres -f database-setup-postgres.sql
```

The backend auto-creates the DB on startup if it does not exist, but tables should be created via SQL scripts. Sequelize model sync is **disabled** to avoid foreign-key compatibility issues.

## Environment Variables

### Frontend (`/.env.local`)

- `GEMINI_API_KEY` — Build-time define, used by AI features
- `ALIYUN_API_KEY` — Build-time define

### Backend (`/backend/.env`)

- `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD` — PostgreSQL connection
- `JWT_SECRET` — JWT signing secret
- `GEMINI_API_KEY`, `DEEPSEEK_API_KEY`, `ALIYUN_API_KEY` — AI service keys
- `PORT` / `HTTPS_PORT` — Defaults to 3001 / 8921
- `CORS_ORIGIN` — Comma-separated allowed origins (optional)
- `PM2_INSTANCES` — Cluster instance count, must match `ecosystem.config.js`

## Architecture

### Frontend

- **Tab-based SPA**: `App.tsx` switches between top-level tabs via local state (`currentTab`). There is no browser URL-based router for the main navigation.
- **Contexts**: `AuthContext` (login/SSO/logout), `NotificationContext` (polling for unread counts), `TaskContext` (background task queue).
- **API layer**: `services/apiService.ts` provides a cached axios client with retry logic, progress tracking for uploads, and request deduplication.
- **Path alias**: `@/*` maps to `./*` in the repository root.
- **TypeScript**: `strict: false`. `pages/MyTasks.tsx` is explicitly excluded from `tsconfig.json` and is not compiled.

### Backend

- **Express HTTPS only**: Runs on port 8921 in development, using self-signed certificates from `backend/certs/`.
- **Dev proxy**: The Vite dev server proxies `/api` and `/uploads` to `https://localhost:8921`.
- **Sequelize ORM**: ~30 models in `backend/src/models/`. Models declare associations in `models/index.ts` but do **not** auto-sync in production.
- **Connection pooling**: Pool size is dynamically calculated based on `PM2_INSTANCES` and total DB connection limits to avoid exhausting PostgreSQL under cluster mode.
- **Cron jobs**: Automated tasks are registered in `backend/src/utils/cronJobs.ts`.
- **File uploads**: Multer stores files locally; MinIO is used for S3-compatible object storage.
- **Socket.io**: Initialized on the same HTTPS server instance for real-time notifications.

### Key Directories

```
pages/              # Top-level page components (tab views)
src/components/     # Shared React components
src/context/        # React contexts
services/           # Frontend API services
backend/src/controllers/  # Express route controllers
backend/src/models/       # Sequelize models
backend/src/routes/       # Express route definitions
backend/src/middleware/   # Auth, rate limiting, upload handling
backend/src/utils/        # Cron jobs, data initialization
backend/sql/              # Migration SQL files
backend/uploads/          # Local file upload storage
```

### Styling

- Tailwind CSS with a custom pink/red primary palette (`#c41e3a`).
- Custom font stack includes `Noto Sans SC` for Chinese text.
- MUI 7 components are used alongside Tailwind.

## Testing

Only the backend has tests. Jest config is at `backend/jest.config.js`.

```bash
cd backend
npm test                    # Run all tests
npx jest src/tests/reaction.test.ts   # Run a single test file
```

## Important Notes

- The README incorrectly states the backend uses TypeORM; it uses **Sequelize**.
- Production domain is `https://learning.newbund31.com`.
- `deploy.sh` and `fix-and-deploy.sh` automate full server deployment (Nginx, SSL, PM2, build).
- `backend/src/models/index.ts` dynamically imports models and sets up associations at runtime; if you add a new model, import it there and add it to the `models` object.

## Communication Language

All interactions with the user should be conducted in **Chinese (中文)**.
