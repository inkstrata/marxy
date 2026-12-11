# Bug hunt 09

**Goal.** The owner asked for another bug catch (11 Dec, a session the owner drove, right after hunt 08). The budget gate
(`--job now`) allowed it under the owner's boost, so this hunt takes the full shape again.

**Owner reports.** None new. B110 (a wheel over a rail panel scrolls the page; #916) is known.

**Base.** `origin/main` at 07294f2f. Hunt 08 (#914) and B110 (#916) were still open pull requests when this hunt started, so
their findings and rows are copied into `known/` and every catcher and verifier treats them as known.

## Round 1

Six axes (PAG, VRB, TXT, HID, CPY, SAN): 48 findings. SAN found no script, request or file past the boundaries.
Round 2 takes the next five by rank (TRF, SCL, LOC, IDX, WRD). WIN is left out of this hunt: its lens needs the real
WebView2 window (`check:tauri`), which catchers may not run.

**Incident.** Verifier F cleared a hung probe with `taskkill` on `python.exe`, which killed every Python process on the
machine, including the hub's Apple TV remote service. The orchestrator restarted it (its scheduled task, then a 200 from
its port). Later briefs say: stop only a process you started, by its PID.

## Round 2

Five axes (TRF, SCL, LOC, IDX, WRD): 31 findings, 23 found by one axis alone. Round 3 (planner-r3) runs PRT, LEG, CMP and
LNC; LNS, MTH and WIN wait.
