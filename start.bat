@echo off
cd /d "%~dp0"

rem ---- 已在运行则不重复启动 ----
netstat -ano | findstr ":5173" | findstr "LISTENING" >nul
if %errorlevel%==0 (
  echo [!] 服务器已在运行：http://localhost:5173
  echo     如需重启请先运行 stop.bat
  echo.
  timeout /t 5 >nul
  exit /b 0
)

echo 正在启动单词岛开发服务器...
echo.
echo 平板请访问（须与电脑同一 WiFi，逐个试哪个能打开，端口均为 :5173）：
ipconfig | findstr /i "IPv4"
echo.
echo 新弹出的窗口是服务器日志，关闭它或运行 stop.bat 均可停止服务器。
echo.
start "minecraft-word-dev" cmd /k npm run dev
timeout /t 3 >nul
