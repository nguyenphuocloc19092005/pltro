@echo off
cd /d %~dp0
start "PLtro backend" cmd /k "cd backend && npm run start:dev"
start "PLtro frontend" cmd /k "cd frontend && npm run dev"
start "PLtro ai-service" cmd /k "cd ai-service && .venv\Scripts\activate && uvicorn app.main:app --reload --port 8000"