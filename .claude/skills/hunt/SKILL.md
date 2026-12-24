---
name: hunt
description: Use when the owner asks for a bug hunt or "find bugs in X", or when a build run's next step offers one. Plans a few axes, sends one catcher per axis, has every finding checked by an agent that did not write it, and turns the confirmed ones into tracker rows as one pull request. Fixes nothing.
---

# A bug hunt

One question first: **is finding more bugs what Marxy needs now?** While forty or more bug rows are open it is not,
and a run is never offered a hunt. When the owner asks for one anyway, say how many rows are open and do it.

Three steps, each adding to files in `work/runs/<date>-hunt-<nn>/`: catch, verify, triage. The blocks and the
helper that writes them are in [format.md](format.md); what each agent is told is in [briefs.md](briefs.md).

## 1. Plan

1. `pnpm work start hunt-<nn> --from origin/main`. Make the run folder: `README.md` (why this hunt), `axes.md`,
   `findings.md`, `verification.md`, `probes/`.
2. The owner's own reports come first, as findings under the prefix `OWN`, each given to the catcher of the axis it
   belongs to.
3. Choose **two to four axes**, six when the owner asked for a wide hunt. An axis is one thing to look for along one
   path through the code. The good ones come from evidence, in this order:
   - a cause that has bitten before, looked for elsewhere (the last hunts' confirmed findings);
   - what changed most since the last hunt;
   - a rule in `AGENTS.md` or `docs/`, assumed broken;
   - an input across the whole app: one long line, a strange encoding, a held key, sleep and resume.
4. Skip ground that came up empty: `work/hunt-coverage.md` lists each axis, its lens, the commit and what it
   confirmed. The same lens goes back only where the code has changed since.

**Aimed at a pull request or a path,** a hunt takes two axes inside the changed files and what calls them. On an open
pull request its findings go to the review, not the tracker.

## 2. Catch

One Sonnet agent per axis, together, in the background, with the catcher's brief. Do not edit the worktree while they
run: they serve its source live. When they are done, `finding.mjs list` shows what each appended; commit and push.

## 3. Verify

Every finding gets one verdict from an agent that did not write it: one Sonnet agent per axis, with the verifier's
brief, each with a browser, so three at once at most. An S1 is verified alone. Then read the proof behind each
confirmed S1 yourself. One that does not show what it says goes back.

One round is the rule. A second is worth it only when the first confirmed two or more bugs that no other axis met.

## 4. Triage

This is judgement, so the session does it.

1. **Look for the cause.** Two findings with one mechanism, or one that comes from a missing guard, make one row: what
   the reader meets, `Covers: <ids>`, the fix at the concern's owner, and a guard that fails on the whole class. The
   symptoms become its tests.
2. **Write rows a builder can start from:** the next free `B<n>`; what the reader meets; severity, `path:line` and the
   probe; a size; an empty branch cell. S1 goes to the top of Next, S2 under it.
3. **An S3 is fixed or dropped.** It gets a row only if it is worth an hour of somebody's time this month. Otherwise it
   stays in `triage.md` with the reason, where a report from the owner can find it again.
4. `triage.md` holds one line per finding: verdict, and the row it became or why it was dropped. Add one row per axis
   to `work/hunt-coverage.md` and one for the hunt to `work/ledger.md`. The `README.md` gets the counts and the table
   from `finding.mjs yield`.
5. Commit as `docs(work): bug hunt <nn>: <n> findings, <m> rows`, push `agent/hunt-<nn>`, and open the pull request
   against `main` with the author's marker as its last line. It is reviewed and merged like any other: not by you.

Tell the owner the S1 rows by name. Nothing is fixed in a hunt.
