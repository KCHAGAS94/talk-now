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

REM CMake 3.31.6 traz ninja 1.12 (aceita caminhos > 260 caracteres no Windows).
REM Instale uma vez com:  %ANDROID_HOME%\cmdline-tools\latest\bin\sdkmanager "cmake;3.31.6"
>"android\local.properties" echo cmake.dir=%ANDROID_HOME:\=\\%\\cmake\\3.31.6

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
