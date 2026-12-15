@echo off
cd /d "%~dp0"
title Stop FlowCore Database
 docker compose stop db
echo Database FlowCore dihentikan. Data tetap tersimpan di Docker volume.
pause
