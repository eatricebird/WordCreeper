@echo off

rem ---- 结束所有监听 5173 端口的进程（即 Vite 开发服务器）----
set FOUND=0
for /f "tokens=5" %%a in ('netstat -ano ^| findstr ":5173" ^| findstr "LISTENING"') do (
  set FOUND=1
  echo 结束进程 PID %%a
  taskkill /PID %%a /F >nul 2>&1
)

if %FOUND%==0 (
  echo 没有发现正在运行的服务器（端口 5173 无监听）。
) else (
  echo 服务器已停止。
)
timeout /t 2 >nul
