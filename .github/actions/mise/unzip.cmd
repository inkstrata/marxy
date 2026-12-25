@echo off
rem unzip for a Windows runner that has none: the archive and `-d <folder>` are read, any other option is passed over.
setlocal
set "zip="
set "dir=."
:next
if "%~1"=="" goto unpack
if "%~1"=="-d" goto folder
set "arg=%~1"
if not "%arg:~0,1%"=="-" if not defined zip set "zip=%~1"
shift
goto next
:folder
set "dir=%~2"
shift
shift
goto next
:unpack
if not exist "%dir%" mkdir "%dir%"
"%SystemRoot%\System32\tar.exe" -xvf "%zip%" -C "%dir%"
