@echo off
chcp 65001 >nul
setlocal
title 命运卡包 - 本地启动器

cd /d "%~dp0"

echo ==========================================
echo        《命运卡包》本地预览启动器
echo ==========================================
echo.

where node >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 Node.js，请先安装 Node.js ^(建议 18+^) 后再双击运行。
    echo 下载地址：https://nodejs.org/
    echo.
    pause
    exit /b 1
)

where npm >nul 2>nul
if errorlevel 1 (
    echo [错误] 未检测到 npm，请检查 Node.js 安装是否完整。
    echo.
    pause
    exit /b 1
)

if not exist "node_modules" (
    echo [提示] 首次启动，正在安装项目依赖，请稍候...
    echo.
    call npm install
    if errorlevel 1 (
        echo.
        echo [错误] 依赖安装失败，请检查网络或代理设置后重试。
        pause
        exit /b 1
    )
    echo.
)

echo [提示] 正在启动本地游戏服务并自动打开浏览器...
echo [提示] 游玩期间请保持本窗口开启；修改 data_tables\*.csv 保存后会自动热更新。
echo [提示] 需要关闭服务时，直接关闭本窗口或按 Ctrl+C 即可。
echo.

call npm run dev -- --host 127.0.0.1 --port 5173 --open
set "EXIT_CODE=%ERRORLEVEL%"

if not "%EXIT_CODE%"=="0" (
    echo.
    echo [错误] 游戏服务异常退出，退出码：%EXIT_CODE%
    pause
)

endlocal
exit /b %EXIT_CODE%
