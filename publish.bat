@echo off
chcp 65001 >nul
cd /d "%~dp0"

echo.
echo 发布功能已合并到内容管理网页，正在打开统一界面...
echo.
call "%~dp0编辑内容.bat"
