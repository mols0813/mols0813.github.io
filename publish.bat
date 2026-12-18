@echo off
chcp 65001 >nul
cd /d "%~dp0"

where git >nul 2>nul
if errorlevel 1 (
  echo.
  echo [错误] 没有找到 git，请先安装 Git for Windows：https://git-scm.com/downloads
  echo.
  pause
  exit /b 1
)

echo.
set /p MSG=更新说明（写一句这次改了什么，直接回车则用默认）:
if "%MSG%"=="" set "MSG=更新站点内容"

git add -A
git commit -m "%MSG%" >nul 2>nul
if errorlevel 1 (
  echo 没有检测到新的改动，无需发布。
  echo.
  pause
  exit /b 0
)
echo 已提交："%MSG%"

echo.
echo 正在推送到 GitHub...
git push
if errorlevel 1 (
  echo.
  echo [失败] 推送没有成功，请检查网络后重试一次。
  echo.
  pause
  exit /b 1
)

echo.
echo 完成！1~2 分钟后 https://mols0813.github.io/ 会自动更新。
echo.
pause
