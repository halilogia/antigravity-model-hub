@echo off
setlocal
cd /d "%~dp0"
title Upstream Kontrol - vahapogut/antigravity-add-model

echo ============================================
echo   Upstream Guncelleme Kontrolu (Salt Okunur)
echo ============================================
echo.

git remote get-url upstream >nul 2>&1
if errorlevel 1 (
  echo "upstream" adresi ekleniyor...
  git remote add upstream https://github.com/vahapogut/antigravity-add-model.git
)

echo GitHub upstream kontrol ediliyor...
git fetch upstream main --quiet
if errorlevel 1 (
  echo HATA: Upstream alinamadi. Internet veya Git baglantisini kontrol et.
  pause
  exit /b 1
)

echo.
echo Bizde olmayan yeni upstream commit'leri:
echo --------------------------------------------
git log HEAD..upstream/main --oneline
echo --------------------------------------------
echo.
echo Not: Bu arac hicbir dosyayi otomatik degistirmez.
echo Yeni ozellik veya hata duzeltmesi varsa inceleyip secebilirsin.
pause
