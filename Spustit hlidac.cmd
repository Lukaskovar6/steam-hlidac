@echo off
title Steam hlidac
cd /d "%~dp0"
start "" /min cmd /c "ping -n 3 127.0.0.1 >nul & start http://localhost:4178"
node server.mjs
pause
