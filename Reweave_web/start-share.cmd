@echo off
cd /d "%~dp0"
node server.mjs --share --open
if errorlevel 1 pause
