@echo off
:: Double-click this file on Windows to start the Ski Nadja Rental server.
title Ski Nadja Rental - Server

cd /d "%~dp0"

echo Starting Ski Nadja Rental...

:: Install dependencies if needed
if not exist "node_modules" (
  echo Installing dependencies (first run only)...
  npm install
)

:: Open browser after short delay
start "" /b timeout /t 2 /nobreak >nul & start "" "http://localhost:3000"

:: Start the server
node server.js

pause
