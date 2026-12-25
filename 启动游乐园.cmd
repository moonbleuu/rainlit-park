@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 请先安装 Node.js 22.12 或更新版本，然后重新打开此文件。
  pause
  exit /b 1
)
if not exist "node_modules\vite\bin\vite.js" (
  call npm ci
  if errorlevel 1 (
    echo 依赖安装未完成，请检查网络后重试。
    pause
    exit /b 1
  )
)
echo 雨夜游乐园正在开启。请保留此窗口，按 Ctrl+C 停止。
call npm run dev -- --open
if errorlevel 1 (
  echo 若端口已被占用，请打开 http://127.0.0.1:5174 查看已运行的游乐园。
  pause
)
