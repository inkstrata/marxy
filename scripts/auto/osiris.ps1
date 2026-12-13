<#
.SYNOPSIS
  Register Marxy's standing automation on Osiris in Task Scheduler, as the current user, no elevation. Idempotent.

.DESCRIPTION
  "Marxy - tick"     every 30 minutes, all day: node scripts/auto/auto.mjs tick (at most 25 minutes per run).
  "Marxy - nightly"  daily 05:15, after the night's agents: node scripts/auto/auto.mjs nightly (at most 4 hours).
  "Marxy - clean"    Sunday 04:30: node scripts/auto/auto.mjs clean (at most 2 hours): old worktrees, branches and logs.
  The clean task waits until Windows counts the machine idle (up to 8 hours); the nightly starts on time; all run below normal priority.

  All run hidden through conhost --headless and scripts\auto\run.cmd, from the main checkout (two folders above
  this script), with stdout and stderr appended to ~\.local\state\fleet\marxy\logs\<tick|nightly|clean>.log. Same pattern as
  command-center's machines\osiris\tasks.ps1. marxy/scripts/auto/osiris.ps1

.PARAMETER Status  Show the tasks. Changes nothing.
.PARAMETER Remove  Unregister the tasks.
#>
[CmdletBinding()]
param([switch]$Status, [switch]$Remove)

$ErrorActionPreference = 'Stop'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$user = "$env:USERDOMAIN\$env:USERNAME"
$logs = Join-Path $HOME '.local\state\fleet\marxy\logs'

$tick    = 'Marxy - tick'
$nightly = 'Marxy - nightly'
$clean   = 'Marxy - clean'

function Show-Status {
    foreach ($n in $tick, $nightly, $clean) {
        $t = Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue
        if (-not $t) { Write-Host ("{0,-16} not registered" -f $n); continue }
        $i = $t | Get-ScheduledTaskInfo
        Write-Host ("{0,-16} {1,-8} last run {2} (result {3}), next {4}" -f $n, $t.State, $i.LastRunTime, $i.LastTaskResult, $i.NextRunTime)
    }
}

if ($Status) { Show-Status; return }

if ($Remove) {
    foreach ($n in $tick, $nightly, $clean) {
        if (Get-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue) {
            Stop-ScheduledTask -TaskName $n -ErrorAction SilentlyContinue
            Unregister-ScheduledTask -TaskName $n -Confirm:$false
            Write-Host "removed $n"
        }
    }
    return
}

$null = Get-Command node -ErrorAction Stop   # run.cmd starts the node on PATH
New-Item -ItemType Directory -Force -Path $logs | Out-Null
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited

function New-MarxyAction([string]$command) {
    # run.cmd does the quoting and the redirection: conhost --headless mangles the nested quotes cmd /s /c needs
    # for a quoted node path, so a task written that way ran nothing and still reported success.
    $launcher = Join-Path $repo 'scripts\auto\run.cmd'
    New-ScheduledTaskAction -Execute 'conhost.exe' -WorkingDirectory $repo -Argument ('--headless cmd.exe /d /c "{0}" {1}' -f $launcher, $command)
}
function New-MarxySettings([TimeSpan]$limit, [switch]$WhenIdle) {
    # Priority 7 is below normal: a build never competes with a game.
    $set = @{ ExecutionTimeLimit = $limit; MultipleInstances = 'IgnoreNew'; Priority = 7 }
    if ($WhenIdle) {
        # Windows itself holds the task until the owner has been away ten minutes, and waits up to eight hours for
        # that. It is not stopped when the owner returns: device.mjs checks between its own steps.
        $set += @{ RunOnlyIfIdle = $true; IdleDuration = (New-TimeSpan -Minutes 10); IdleWaitTimeout = (New-TimeSpan -Hours 8); DontStopOnIdleEnd = $true }
    }
    New-ScheduledTaskSettingsSet @set -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
}

$tickTrigger = New-ScheduledTaskTrigger -Once -At (Get-Date).Date -RepetitionInterval (New-TimeSpan -Minutes 30)
Register-ScheduledTask -TaskName $tick -Action (New-MarxyAction 'tick') -Trigger $tickTrigger -Principal $principal `
    -Settings (New-MarxySettings (New-TimeSpan -Minutes 25)) -Force `
    -Description 'Marxy automation tick, every 30 minutes. marxy/scripts/auto/osiris.ps1' | Out-Null
Write-Host "registered $tick"

$nightTrigger = New-ScheduledTaskTrigger -Daily -At '05:15'
# Not held for idle: Windows' idle state also needs the processors and disks quiet, which the hub's agent runs keep from
# happening, so on such mornings the nightly never started. device.mjs stands down by itself when the owner is here.
Register-ScheduledTask -TaskName $nightly -Action (New-MarxyAction 'nightly') -Trigger $nightTrigger -Principal $principal `
    -Settings (New-MarxySettings (New-TimeSpan -Hours 4)) -Force `
    -Description 'Marxy nightly full verify and installer check on origin/main. marxy/scripts/auto/osiris.ps1' | Out-Null
Write-Host "registered $nightly"

$cleanTrigger = New-ScheduledTaskTrigger -Weekly -DaysOfWeek Sunday -At '04:30'
Register-ScheduledTask -TaskName $clean -Action (New-MarxyAction 'clean') -Trigger $cleanTrigger -Principal $principal `
    -Settings (New-MarxySettings (New-TimeSpan -Hours 2) -WhenIdle) -Force `
    -Description 'Marxy weekly cleanup of old worktrees, branches and logs. marxy/scripts/auto/osiris.ps1' | Out-Null
Write-Host "registered $clean"
