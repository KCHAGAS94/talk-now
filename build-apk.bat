@echo off
REM Gera o APK de release localmente e copia para a pasta apk\
REM Uso:  build-apk          (build rapido, reaproveita a pasta android\)
REM       build-apk clean    (regera android\ do zero - use depois de mudar app.json ou instalar pacote nativo)

setlocal
cd /d "%~dp0"

if not exist "node_modules\expo" (
  call npm install
  if errorlevel 1 goto :erro
)

if /i "%1"=="clean" (
  call npx expo prebuild --platform android --clean --no-install
  if errorlevel 1 goto :erro
) else if not exist "android\gradlew.bat" (
  call npx expo prebuild --platform android --no-install
  if errorlevel 1 goto :erro
)

REM Precisa de um CMake com ninja 1.12 (aceita caminhos > 260 caracteres no Windows).
REM Usa o primeiro que existir nesta maquina:
REM   1) %ANDROID_HOME%\cmake\3.31.6  (instale com sdkmanager "cmake;3.31.6")
REM   2) D:\Android\cmake-3.22.1-ninja1.12  (copia do 3.22.1 com ninja 1.12.1)
set "CMAKE_DIR="
if exist "%ANDROID_HOME%\cmake\3.31.6\bin\cmake.exe" set "CMAKE_DIR=%ANDROID_HOME%\cmake\3.31.6"
if not defined CMAKE_DIR if exist "D:\Android\cmake-3.22.1-ninja1.12\bin\cmake.exe" set "CMAKE_DIR=D:\Android\cmake-3.22.1-ninja1.12"
if not defined CMAKE_DIR (
  echo *** Nenhum CMake com ninja 1.12 encontrado. Instale com: sdkmanager "cmake;3.31.6"
  goto :erro
)
set "SDK_ESC=%ANDROID_HOME:\=\\%"
set "SDK_ESC=%SDK_ESC::=\:%"
set "CMAKE_ESC=%CMAKE_DIR:\=\\%"
set "CMAKE_ESC=%CMAKE_ESC::=\:%"
>"android\local.properties" echo sdk.dir=%SDK_ESC%
>>"android\local.properties" echo cmake.dir=%CMAKE_ESC%

cd android
REM So arquiteturas de celular (arm) = build bem mais rapido e APK menor
call .\gradlew.bat assembleRelease -PreactNativeArchitectures=arm64-v8a,armeabi-v7a
if errorlevel 1 goto :erro
cd ..

if not exist "apk" mkdir apk
copy /y "android\app\build\outputs\apk\release\app-release.apk" "apk\MyEnglishLoop.apk" >nul

echo.
echo ===============================================
echo  APK gerado: %cd%\apk\MyEnglishLoop.apk
echo ===============================================
exit /b 0

:erro
echo.
echo *** Falha ao gerar o APK ***
exit /b 1
