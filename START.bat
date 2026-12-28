@echo off
:: Double-click this file on Windows to start Ski Nadja Rental.
title Ski Nadja Rental
cd /d "%~dp0"

set "NODE=node"
if exist "runtime\node.exe" set "NODE=runtime\node.exe"

"%NODE%" --version >nul 2>&1
if errorlevel 1 (
  echo.
  echo   Node.js is not installed. Install the LTS version from https://nodejs.org
  echo   and double-click START.bat again.
  echo.
  pause
  exit /b 1
)

"%NODE%" server.js --open
pause
