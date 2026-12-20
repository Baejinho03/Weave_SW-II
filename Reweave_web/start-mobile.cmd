@echo off
cd /d "%~dp0"
node server.mjs --mobile --open
if errorlevel 1 pause
