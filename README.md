# Healthcare Change Impact Intelligence Platform

A full-stack healthcare monitoring project that predicts the impact of changes across connected healthcare modules and helps admins make safer deployment decisions.

## Features

- Admin login with FastAPI and Next.js
- Healthcare module and dependency management
- Change impact analysis
- Risk level prediction: LOW, MEDIUM, HIGH
- Deployment decisions: SAFE TO DEPLOY, REVIEW REQUIRED, BLOCK DEPLOYMENT
- Real-time backend event simulation
- Standard dashboard
- Advanced dashboard with KPI cards, charts, dependency graph, event filters, and admin controls

## Tech Stack

- Frontend: Next.js, React, TypeScript, Tailwind CSS, Recharts
- Backend: FastAPI, Python
- Database: SQLite

## Run Backend

```powershell
cd "D:\HEALTHCARE\BACKEND"
python -m uvicorn backend:app --reload --host 127.0.0.1 --port 8000
```

## Run Frontend

```powershell
cd "D:\HEALTHCARE\frontend"
npm install
npm run dev
```

## Login

```text
username: admin
password: admin
```

## URLs

```text
Frontend: http://127.0.0.1:3000
Backend docs: http://127.0.0.1:8000/docs
Standard dashboard: http://127.0.0.1:3000/dashboard
Advanced dashboard: http://127.0.0.1:3000/dashboard/advanced
```
