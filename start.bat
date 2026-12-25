@echo off
cd /d "%~dp0"
"C:\nodejs\node.exe" server.js
if errorlevel 1 pause
