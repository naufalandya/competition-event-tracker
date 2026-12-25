@echo off
echo Starting Master Event Tracker on Port 7000...
cd /d "d:\Andya\Lomba\event-tracker"
wscript.exe "d:\Andya\Lomba\event-tracker\run-daemon.vbs"
timeout /t 2 /nobreak >nul
start http://localhost:7000
echo ====================================================
echo  Master Event Tracker is running in background!
echo  URL: http://localhost:7000
echo ====================================================
