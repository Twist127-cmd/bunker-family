@echo off
rem ===========================================================
rem  BUNKER FAMILY - lanceur de la version web (double-clic)
rem  Reconstruit le contenu, demarre le serveur local et ouvre
rem  le navigateur. Fermer cette fenetre arrete le jeu.
rem ===========================================================
chcp 65001 >nul
title BUNKER FAMILY - serveur local
cd /d "%~dp0.."

set "URL=http://localhost:5173/"

rem --- Deja lance ? On ouvre simplement le navigateur.
netstat -ano | findstr ":5173" | findstr "LISTENING" >nul
if %errorlevel%==0 (
  echo Le jeu tourne deja : ouverture du navigateur...
  if not defined BF_NO_BROWSER start "" "%URL%"
  timeout /t 2 >nul
  exit /b 0
)

rem --- Node.js present ? Sinon, recherche dans les emplacements d'installation habituels.
where node >nul 2>nul
if errorlevel 1 (
  if exist "%LOCALAPPDATA%\Programs\nodejs\node.exe" (
    set "PATH=%LOCALAPPDATA%\Programs\nodejs;%PATH%"
  ) else if exist "%ProgramFiles%\nodejs\node.exe" (
    set "PATH=%ProgramFiles%\nodejs;%PATH%"
  ) else if exist "%ProgramFiles(x86)%\nodejs\node.exe" (
    set "PATH=%ProgramFiles(x86)%\nodejs;%PATH%"
  )
)
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  Node.js est introuvable.
  echo  Installez Node.js LTS depuis https://nodejs.org puis relancez ce fichier.
  echo.
  pause
  exit /b 1
)

rem --- Premiere installation
if not exist "node_modules" (
  echo Installation des dependances, une seule fois...
  call npm install
  if errorlevel 1 ( pause & exit /b 1 )
)
if not exist "web\generated\portraits.js" (
  echo Preparation du casting et des portraits, une seule fois...
  call npm run setup
  if errorlevel 1 ( pause & exit /b 1 )
)

rem --- Reconstruction du contenu (prend en compte vos modifications)
echo.
echo Construction du contenu...
call node tools\build_content.mjs
if errorlevel 1 (
  echo.
  echo  Le contenu contient une erreur : voir le message ci-dessus.
  pause
  exit /b 1
)

rem --- Ouverture du navigateur dans 2 secondes, puis serveur
if not defined BF_NO_BROWSER start "" /min cmd /c "timeout /t 2 >nul & start "" "%URL%""
echo.
echo  ==========================================================
echo    BUNKER FAMILY tourne sur %URL%
echo    Mode developpeur : %URL%web/?dev
echo    FERMEZ CETTE FENETRE pour arreter le jeu.
echo  ==========================================================
echo.
node tools\serve.mjs
