@echo off
setlocal
cd /d "%~dp0"
title Antigravity model patch installer
set "EXE=%LOCALAPPDATA%\Programs\Antigravity\Antigravity.exe"
set "LOG=%~dp0deploy-last.log"

echo ============================================
echo   Antigravity - yeni model panelini kur
echo ============================================
echo.
echo ADIM 1: Antigravity'yi tamamen kapat.
echo         Tepsi simgesine sag tik - Cikis.
echo.
echo ADIM 2: Bu pencerede Enter'a bas.
echo.
pause >nul

echo.
echo Antigravity'nin kapanmasi bekleniyor...
set /a tries=0
:wait
powershell -NoProfile -Command "if (Get-Process -Name Antigravity -ErrorAction SilentlyContinue) { exit 1 } else { exit 0 }"
if not errorlevel 1 goto ready
set /a tries+=1
if %tries% GEQ 45 goto stillopen
timeout /t 2 /nobreak >nul
goto wait

:stillopen
echo.
echo HATA: Antigravity hala calisiyor.
echo Gorev Yoneticisi'nde kalan Antigravity sureclerini kapat,
echo sonra bu dosyayi tekrar calistir.
echo.
pause
exit /b 1

:ready
echo Kapandi. Kurulum yapiliyor... (cikti dosyaya da yaziliyor)
echo.
call node scripts/deploy.mjs > "%LOG%" 2>&1
set "RC=%ERRORLEVEL%"
type "%LOG%"
echo.

if not "%RC%"=="0" goto failed

echo ============================================
echo   BASARILI - panel kuruldu
echo ============================================
echo.
findstr /C:"API provider" "%LOG%" >nul 2>&1
if not errorlevel 1 echo Kontrol: yeni panel pakete yazildi.
echo.
echo Antigravity aciliyor. Ayarlar - Models:
echo   ustte "API provider" yazacak, 3 secenek olacak.
echo.
if exist "%EXE%" start "" "%EXE%" --remote-debugging-port=0
pause
exit /b 0

:failed
echo ============================================
echo   BASARISIZ - hata kodu %RC%
echo ============================================
echo.
echo Log: %LOG%
echo Bu dosyayi asistana gonder.
echo.
pause
exit /b %RC%
