@echo off
rem Runs one auto.mjs command for a Task Scheduler task on Osiris, its output appended to its log in the state folder.
rem The task starts this file through conhost --headless, which mangles the nested quotes cmd /s /c needs for a
rem quoted program path, so the quoting and the redirection live here instead. Usage: run.cmd ^<tick^|nightly^|clean^>
setlocal
set "LOGS=%USERPROFILE%\.local\state\fleet\marxy\logs"
if not exist "%LOGS%" mkdir "%LOGS%"
cd /d "%~dp0..\.."
node "%~dp0auto.mjs" %1 >> "%LOGS%\%1.log" 2>&1
exit /b %errorlevel%
