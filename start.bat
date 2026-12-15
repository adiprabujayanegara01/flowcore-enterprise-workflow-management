@echo off
cd /d "%~dp0"
title FlowCore Enterprise
if not exist .env (
  echo File .env belum ada. Jalankan install.bat terlebih dahulu.
  pause
  exit /b 1
)
docker compose up -d db
if errorlevel 1 (
  echo Database gagal dijalankan. Pastikan Docker Desktop aktif.
  pause
  exit /b 1
)
echo FlowCore akan dibuka di http://localhost:3000
npm run dev
