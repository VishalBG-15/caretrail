@echo off
rem Double-click to run CareTrail locally (no MySQL / Maven install needed).
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0start-local.ps1" %*
if errorlevel 1 pause
