@echo off
title GlassDrop PC Server
cd /d "%~dp0"

echo.
echo ========================================
echo           GlassDrop PC Server
echo ========================================
echo.

where node >nul 2>&1
if errorlevel 1 (
    echo [ERROR] Node.js is not installed or not found in PATH.
    echo.
    echo Please install Node.js LTS from:
    echo   https://nodejs.org
    echo.
    echo After installing Node.js, restart this script.
    echo.
    pause
    exit /b 1
)

node server.js
if errorlevel 1 (
    echo.
    echo [ERROR] GlassDrop PC Server exited with an error.
    echo.
    pause
    exit /b 1
)
