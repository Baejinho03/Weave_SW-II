@echo off
cd /d "%~dp0"
node server.mjs --direct --open
if errorlevel 1 pause
