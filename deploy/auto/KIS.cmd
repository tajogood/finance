@echo off
cd /d "%~dp0"
where py >nul 2>nul
if errorlevel 1 (python kis.py) else (py -3 kis.py)
pause
