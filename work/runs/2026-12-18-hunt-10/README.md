# Bug hunt 10

**Goal.** The owner asked for a bug catch (18 Dec, a session the owner drove: "marxy bug catch"). The budget gate
(`usage --job now`) allowed it under the owner's boost (5-hour 42%, weekly 62%, headroom 36%), with `lightOnly`
because the owner is at the machine, so this hunt runs at most four catchers at once to keep browser probes light.

**Owner reports.** None.

**Base.** `origin/main` at f3104402. Open pull requests whose areas count as in flight, not as new findings:
#1059 (menu shape), #1056 (glance read), #1055 (geometry table splice), #1047 (file words), #1006 (Source open
stall), #949 (palette hold on 2 MB pages).
