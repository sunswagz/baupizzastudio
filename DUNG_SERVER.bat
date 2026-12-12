@echo off
chcp 65001 >nul
title DUNG BAU PIZZA SERVER
echo Dang dung tien trinh dang nghe cong 3000...
for /f "tokens=5" %%P in ('netstat -ano ^| findstr ":3000" ^| findstr "LISTENING"') do (
  taskkill /PID %%P /T /F >nul 2>&1
)
echo Da gui lenh dung server.
pause
