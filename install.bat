@echo off
cd /d "%~dp0"
title FlowCore Enterprise Installer
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0install.ps1"
if errorlevel 1 (
  echo.
  echo Installer berhenti kerana ada error. Baca pesan di atas.
  pause
)
