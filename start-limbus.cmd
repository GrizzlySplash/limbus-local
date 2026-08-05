@echo off
title Limbus Local
powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-limbus.ps1"
if errorlevel 1 pause
