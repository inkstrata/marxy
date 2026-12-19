# Where Marxy stands, and what comes next

Written 2026-12-18 on Osiris, from `main` at `801e18c7`. An analysis and an order of work, not a change: nothing in
`apps/`, `packages/` or `docs/` is touched. It comes with 21 tracker rows, the week's queue rewritten
(`weeks/2026-12-18.md`) and one design pass begun on its own pull request (`reports/2026-12-18-file-verbs/`, branch
`agent/file-verbs-design`). The owner's request is in `PROMPT.md`; the four surveys behind the numbers are in `notes/`.

## Bottom line

**The breadth is built. What is left is depth: keeping what is typed, checks that tell the truth, the last of what
was ruled, and the first things a reader expects to do to a file.**

- **Reading is done, for a first release.** Markdown, text, code, data, logs, diffs, notebooks, mail, archives, PDFs,
  images, audio and video, fonts, spreadsheets, Word documents, decks and databases each open as a page, a tree, a
  table, a viewer or their bytes; Read and Source, the Line, tabs and two panes, find, search, notes, versions,
  History, the columns over the whole disk, looks, and thirteen kits are on `main`. No survey found a kind of file
  or a way of reading that is missing and wanted.
- **Two things lose what the reader typed, and both are known.** B195 (typing after "Open without saving") is in
  flight; B174 (a held key acts again and again) is first in the queue. A third is not a bug but a gap: nothing typed
  survives the app's death (section 5, R33).
- **The checks that guard a night's merges do not pass, so they guard nothing.** The Windows nightly has no green
  run on record and the browser nightly was red on every night from 10 to 18 December. Section 3 finds the causes:
  of nine red cases, seven are a test or a guard gone stale and two are not yet known. They are pieces 3 and 4 of
  the queue, before any feature.
- **Design is ahead of building by 33 rows.** Six ruled designs wait to be built: the menus, the file words, Keys,
  HTML pages, Look as a kit and the explorer's rest (section 2). That is two to three weeks of the runs at the pace
  of a week without the boost. No new design is needed to keep building.
- **One design was missing, and it is begun.** Marxy cannot rename, move or remove a file. The owner ruled on 17
  December that it may, "treated with rigor"; the pass is written with a working prototype and nine decisions
  (section 7). Two of its pieces need no ruling and are in the week.
- **A release waits on the owner, not on code.** v0.2.0 is built, versioned and has its notes; the tag waits on R14,
  and five questions nobody has asked yet are filed as R34 (section 4): chiefly that only macOS gets a download.
- **Three platforms, one of them looked at.** Only Windows has a check that drives the real window, and it is the
  red one. Nothing presses a key in Marxy's window on macOS or Linux (S21).

The order of work that follows from this is section 6, and it is the week's queue.

## 1. How this was done

Four read-only surveys of `main` at `801e18c7`, each written to `notes/` by a scout and read in full here:
`product-gaps.md` (what a reader can and cannot do), `release-and-ci.md` (the release's gates and the health of the
checks), `research-vs-code.md` (what the research asked for against what was built) and `design-matrix.md` (every
design report against what has landed). Their claims are marked read or inferred. The claims this report leans on
were checked against the source by hand, and four of them changed:

| A survey said | Checked | What was found |
| --- | --- | --- |
| Ten later fixes to the glance sit on an unlanded branch | each commit of `agent/explorer-glance` against `main` | the branch has six fix commits (the rest are merges), and all six are on `main` (`kits/context-glance.ts:64`, `:132-135`; `explorer/glance-page.ts:23`, `:151-163`; `explorer/page.ts:585-595`); a row written for them was removed again |
| A rename by another program carries the tab and the notes only | the stores keyed by path | the encoding choice follows too (`document/encoding.ts:208-240`); Recent, pins, the kind chosen, trust, the reading place and the earlier copies do not (B205) |
| The notice key may be lost on a Mac | `pane/keys.ts:110-127` and the test | the key works; the test reads a field chords no longer carry (B202) |
| Seven browser files are red for real | the four left after #1061, run on `main` | all four are still red, and one of them has three cases redder than the nightly saw (B201) |

Run for this report: the four red browser files on `main`'s code (81 cases: 74 pass, 7 fail, section 3), and
`pnpm work todo --check` after every change to the tracker. Nothing else was built or run; the real window was not
opened.

## 2. Where it stands

**What a reader can do** (`notes/product-gaps.md`, section A). Open a file from the command line, a dialog, a drop,
the Line, Places or the columns; read it typeset, or as a tree, a table, a listing, a card of facts, a viewer or its
bytes; switch to Source over the exact bytes and save atomically, with a refusal when the file changed underneath;
find in the page, in Source and across places, with a staged replace; keep notes in the margin; go back to an
earlier copy or look at a file's commits; export and copy in a dozen forms; restore the session; change the look.
The limits a reader meets are in section 5.

**The tracker, after this report's rows:** 210 rows.

| Section | Rows | What is in it |
| --- | --- | --- |
| Carry over | 4 | the lost branches' rows, Linux on a desktop, the browser files that fail on WebKit, the hosted Windows files |
| Next | 61 | 22 bugs, 34 features, two design passes (R29, R33), two spikes (S20, S21) and E22 |
| Structure, Big files | 17 | one key router, the layering cycle, long functions; windowing and the 1 to 5 MB slow spots |
| To try in a real window | 10 | by hand, on an installed build |
| Waiting on the owner | 7 | section 7 |
| Parked, Later | 107 | 73 bugs, nearly all S3, from hunts 07 to 10; later features; spikes |
| Housekeeping | 4 | the machines and the cycle |

Of the 99 bug rows, 2 are S1, 18 are S2 and 72 are S3 (7 name no severity). The hunts find bugs faster than they
are fixed, but the worst are fixed first: hunt 10 (#1060) made 22 rows on 18 December, and its two S1s were at the
head of the queue the same day.

**Designs against builds** (`notes/design-matrix.md`).

| Design | Ruled | Built | Rows left |
| --- | --- | --- | --- |
| Kits, in five places of the window | yes | the registry, the rail, pages, the Foot, Notes, a kit's panel in the Side | F105 (the Side's unbuilt uses, new) |
| The explorer, as columns | yes | columns, the table, the glance, places, pictures, narrow windows | F35, F42, F52 |
| History | yes | read-only, with renames, submodules, grafts | none |
| The column's place | yes | Offset, the Column setting, direction | none |
| Look as a kit | yes | the session, the preview, the Side panel | F50, F51 |
| Keys and Kits | yes | Kits, the keymap's one owner | F66 to F70 |
| A menu on every right-click | yes | the owner, the shape, the panels | F89 (in flight) to F93 |
| HTML pages | yes | the sealed-frame spike, where a file came from | F71 to F76, F78 to F81 (and F82 to F85 later) |
| The file words | yes | the rule | F94 to F98, F58 to F60 |
| The Git kit | no: seven decisions open (R27) | nothing | written when it is ruled |
| The file verbs | no: written 18 Dec, nine decisions (R29) | nothing | B205 and S20 now, the rest when ruled |
| Atlas, Backup | no: a pass each (R25, R22) | nothing | |

Thirty-three ruled rows wait in Next. Named in designs and never ruled or rowed: Binder and Commonplace (the kits
design asks "wanted?" and the box is unticked), a list view, a volume's free space, and a drag out of the columns to
another program. They stay out of the tracker until the owner wants them.

**The research** (`notes/research-vs-code.md`). The typography research is applied where it matters to an English
reader: face, measure, leading, hyphenation, hanging punctuation, the grid, contrast. The big-files research is the
plan of record and about half built (the geometry table, the worker parse, the scheduler; windowing is L23 and E22).
Thirteen proposals were filed on a board that no longer exists and have no row; the two a reader would feel are
rows now (F101, hyphenation by language; F102, a README's `<details>`), and the other eleven are one row to decide
(R35).

## 3. The health of the checks

**Pull requests are checked well; the merged whole is not.** A pull request runs the gates and the suites its diff
touches, on three systems, and is reviewed by a second model. What it does not run is the browser suite (two hours)
or the real window. Those run at night, and at night they are red:

| Check | What it is | State | Cause, found here |
| --- | --- | --- | --- |
| `ci` on `main` | `pnpm verify`, full tier, three systems | 90 green, 11 red, 54 cancelled of 155 runs since 11 December: 89% of those that finished | recorded by the runs: a macOS job queued for two days, a cancelled macOS job, and #1001 (reverted by #1031) |
| Windows nightly, `tauri` | `check:tauri`: about 120 cases in the real WebView2 window | red: 119 pass, 1 fail | a stale case. It counts a Settings row for every proposal, and since #1042 the proposals that switch a kit are in Kits (`tauri-check.mjs:310-312`, `settings/settings.ts:31`). B199 |
| Windows nightly, `cargo` | the shell's Rust tests | red: 704 pass, 1 fail | not known. "the watch was not registered again" after a reconcile (`watch/spawn_notify.rs:939-945`), within a wait of 1.5 s: a lost watch or a short wait. B200 |
| `browser-nightly` | 309 browser files on a hosted Windows runner | red on each of its last ten runs | below |
| macOS device nightly | install and verify on the Mac | "slept" on most nights; the last verify was 8 December | the machine sleeps; not a fault of the code |
| Linux | unit suites, `cargo test`, a smoke launch under Xvfb | green | nobody has used it (M3) |

No Windows nightly has passed since the automation began keeping them (9 December): two were red on test faults
(fixed by #947), seven did not run (presence, fixed outside this repository), and the first to run again, on 18
December at `68892742`, is the row above.

**The browser nightly's reds.** The run of 18 December (50337979671: 2,739 pass, 12 fail) marked seven files real and
four as failing only under load. #1061 mended three. The other four, run alone on `main` for this report:

| File | Case | Cause | Row |
| --- | --- | --- | --- |
| `module-state` | `app.ts` is under 300 lines | it is 308: grown a few lines at a time by pull requests that never ran the guard | B201 |
| `shell-boundary` | `invoke(` only under the shell folder | the run spike's two probe files under `work/` (#1043); the scan leaves out tests and scripts, not `work/` | B201 |
| `shell-boundary` | three cases on the command list | newer than the nightly: #1057 added the `origin` commands, and the test keeps its own list of modules and a count of 63. The app is right | B201 |
| `notices-pill` | the notice key on a Mac | the test reads `.command` off a chord; since #1051 the keymap holds it. The app is right | B202 |
| `live-reload` | one appended line changes a handful of nodes | thirty blocks at the end of the page are set again. Not known why: the one red that may be the app | B203 |

**The pattern under them.** Seven of the nine red cases are a guard or a test that a pull request changed the ground
under and never ran; the other two (the watch, the reload) are not yet known. Six of the seven need no browser at
all (each takes milliseconds) and still run only at night, because their files live beside the browser files. Moving the guards that need no browser to where every pull
request runs them is part of B201, and it is the cheapest thing in this report: the next stale guard then fails the
pull request that staled it. The second half of the pattern is that a red night changes nothing: no run is held by
a red nightly, so nine reds stood for nine days. Once pieces 3 and 4 land, a red nightly is news again, and the day
run's triage (which files what is real) has a clean list to compare with.

**What no check covers.** `check:tauri` returns at once off Windows (`tauri-check.mjs:31`), so the window on macOS
and Linux is checked only by launching it. The cost showed on 18 December, when HTML pages were found blank on macOS
by a spike that happened to open one (#1046). S21 is the spike for a driver there.

## 4. The release

`reports/2026-11-26-release-readiness/` proposed v0.2.0 as a macOS pre-release, and most of it is done: the version
is 0.2.0 in all three files, the notes and the README's install section exist, and `release.yml` checks the tag
against the version, requires a green `ci` on the tagged commit, and builds and seals the DMG
(`notes/release-and-ci.md`, section A). What is left:

1. **The decision (R14).** Nothing else on this list matters until it is made.
2. **A green `ci` on the commit that is tagged.** The one tag attempt (27 November) failed on exactly this. With
   cancelled macOS runs common, the tag wants a quiet hour.
3. **A person on the build.** No DMG made after 27 November has been installed from a download or used by hand, and
   the rows to try in a real window (W5 to W12, B184) are open.
4. **The two S1 rows** (pieces 1 and 2).
5. **Nights that pass** (pieces 3 and 4), so the tagged commit has more behind it than its own pull request.

**Five questions nobody has asked, now R34**, each with a recommended answer for a pre-release:

| Question | Today | Recommended |
| --- | --- | --- |
| A Windows download | `release.yml` builds macOS only; the Windows installer is built and self-signed on one machine | add a Windows job to `release.yml`: Windows is the system Marxy is most checked on |
| Signing | macOS ad hoc and not notarised; Windows self-signed | keep both while it is a pre-release, and say in the notes what each system's warning will be; buy signing when a release is meant for strangers |
| How a reader learns of a new version | there is no updater, and Marxy never calls out | the release page only, for now. A check the reader runs by hand is the one form that keeps the no-network rule, and it wants its own ruling |
| Where a report goes | nothing: no template, no address | GitHub issues, with a template that asks for the system, the version and the file's kind |
| Intel Macs | not built, and not said | say so in the notes |

One line of the notes is stale: `docs/releases/0.2.0.md` says Linux has never been built, and it is built every
night (#880). It is left for the pull request that next touches the notes.

## 5. What is missing, with no row until now

Ranked by what a reader would feel. The first two are the report's main findings; each of the others is one row.

| # | Gap | Evidence | Row |
| --- | --- | --- | --- |
| 1 | No rename, move, new folder or delete. A reader of folders can only look | `packages/shell-api/src/index.ts`: no method removes, renames or makes a folder | R29 (begun), B205, S20 |
| 2 | Nothing typed survives the app's death | no draft or autosave of a document in `apps/desktop/src`; typing in Source is folded in only when Source is left | R33 |
| 3 | The columns show a folder as it was when it was opened | `explorer/page.ts:356` lists once; nothing watches or lists again | B204 |
| 4 | A file renamed by another program loses its place, its pin, its kind, its trust and its copies | section 1; `files/moved.ts` does not exist yet | B205 |
| 5 | No real-window check on macOS or Linux | section 3 | S21 |
| 6 | No Print command: printing is a form of Export | `left/panels/export.ts:410` | F99 |
| 7 | A release reaches macOS only, unsigned, with no way to hear of the next | section 4 | R34 |
| 8 | No first page for a new reader; on Windows and Linux no menu bar either | `docs/using-marxy.md:549-551` | F100 |
| 9 | German and French are hyphenated by English rules | `packages/typeset/src/hyphenate.ts`: en-us and en-gb only | F101 |
| 10 | A README's `<details>` is flattened unless the file is granted raw HTML | `packages/core/src/sanitize/policy.test.ts:12-16` | F102 |
| 11 | No spell check where the reader types | every `spellcheck` in the app is `false` | F103 |
| 12 | One window | `docs/desktop-shell.md`; an open decision since the October audit | F104 |
| 13 | The Side's designed uses are a third built | `notes/design-matrix.md`, section B | F105 |
| 14 | Nothing checks that a control has a name and a role | 462 `aria-` uses, no test that reads them | F106 |
| 15 | The automation cannot top up a row that says "after" a row that has landed | `scripts/auto/lib/next.mjs:11` | A3 |

Known and left without a row, because nobody has asked: interface languages other than English, touch, rotating an
image, the layout of Word documents and decks, and a phone build (researched and deferred by the owner on 17
December).

### The drafts pass (R33), in brief

**Why it is next after the file verbs.** The owner made typed text lost without a word an S1 on 18 December (B195).
The widest case of it is not a bug: a crash, a forced restart or a dead battery takes everything typed since the
last save, in every tab and every scratch document, and the next start says nothing. Every editor a reader has used
keeps a draft. Marxy keeps earlier copies of what was saved (Versions) and nothing of what was not.

**What makes it a design and not a row.** Marxy's promise is that nothing is written until the reader saves, and
that what it keeps on disk is listed and can be cleared (Settings › Privacy). A draft is a write the reader did not
ask for. The pass decides:

1. **What is kept.** Recommended to test first: the changes over the file's bytes (the store's own splices), never a
   second copy of the file, so a 5 MB file with one changed line costs a line. Scratch documents are kept whole: they
   have no file.
2. **Where and for how long.** The data folder, beside the versions, with the same caps and the same row in Privacy;
   gone when the document is saved, discarded or closed with a "no".
3. **When it is written,** and what that costs on a big file: at a pause in typing, never on a key, bounded by the
   change. Typing in Source is not in the document until Source is left, so the pass also says what "typed" means
   there.
4. **What the next start does.** A notice on the restored tab, not a dialog: "Marxy closed with unsaved changes to
   `notes.md` · Restore them · Discard". And what it does when the file changed on disk meanwhile: the same two
   choices the reader has today when a file changes under unsaved edits.
5. **What it must never do.** Write beside the reader's file, write a file's text somewhere a sync client uploads,
   keep a draft of a file opened in Lockdown, or restore without saying so.
6. **What the docs then promise.** "Nothing is written until Save" becomes "nothing of yours is changed until Save".

It waits for R29's ruling only because both passes answer the same question, what Marxy may write without being
asked, and the owner should answer it once. Its row says so; the owner can start it sooner.

## 6. The order of work

The week's queue is `weeks/2026-12-18.md`: 41 pieces, of which the first 21 are the week and the rest the order
after it. The reasons for the order:

1. **Data loss first** (pieces 1 and 2), as always.
2. **Then the red checks** (3 and 4), before any feature. Last week merged 93 pull requests; with the nights red,
   nothing proves the sum of them. These two pieces are small: seven of the nine red cases are a line or two each,
   and two need finding out first.
3. **Then what is in flight** (5 and 6): the one file menu, and the file verbs' design.
4. **Then what the owner asked for on 17 December**, in the order a reader meets it: the two bugs from the reports
   (7, 8), the words a file is described in (9, 13, 14), the menu on every right-click (12), and the ground under
   the file verbs (10, 11), which is built before the ruling because both pieces are needed whichever way the nine
   decisions go.
5. **Then hunt 10's wrong results** (15 to 21), as cause rows by how much each covers.
6. **Then the rest** (22 to 41): the two cause rows the first plan held (line starts, encodings), the menus in
   fields and viewers, the rest of the words, the columns that list again, the window check for macOS and Linux,
   then the kits that were ruled and never started: Keys (34, 35), Lockdown and Run (36, 37), Look (40).

**Why the queue is longer than a week.** The owner asked for the queue to hold the most important work upcoming.
There is also a reason in the machinery: when the queue runs short the runs top up from the tracker, and the top-up
passes over every row whose text says "after" another row, whether or not that row has landed (A3). Seven ruled
rows are behind that rule today, so only the queue can schedule them.

**What the queue leaves out, on purpose.** The rest of HTML pages (F73 to F81) until Run and Lockdown have landed;
the Keys page (F68 to F70) until its two prerequisites have; the geometry table's readers (E22, an L); every S3 bug.
None of them is urgent, and each is named under the table for the plans after.

**What would change the order.** The owner's rulings: R29 ruled turns into five build rows that go ahead of piece
22; R14 ruled as "tag" puts a person on a Mac build ahead of everything but the S1s; R27 ruled adds twelve pieces
for the Git kit, which is the one large feature a reader of repositories will ask for after the file verbs.

## 7. Design passes and rulings

**Begun: the file verbs (R29).** `reports/2026-12-18-file-verbs/README.md`, on its own held pull request. Seven
verbs (rename, new folder and new file here, duplicate, move, move to trash, delete for good, undo) under ten rules
of rigor, each with the test that proves it: the trash before anything else, nothing replaced without the reader
seeing both, a question that names and counts what goes and removes only what it counted, links never followed, a
refused list (places' roots, Marxy's own folders, files kept online, the system's folders), and a record of every
change. One owner in the shell (`src-tauri/src/change/`), eight commands, no new dependency. A prototype that does
all of it over a pretend disk, with 105 checks. Nine decisions for the owner, each with a recommended answer; the
weightiest are where changes are allowed (V1: wherever the reader looks) and that Marxy draws the question itself
(V4).

**Next: drafts (R33).** Section 5.

**After them: Atlas (R25).** It weighs a whole tree and offers to free space, so it leans on both: on the file verbs
for removing, and on what Marxy may keep on disk for its map.

**No pass needed.** The menus, the file words, Keys, HTML pages, Look and the explorer's rest are ruled and rowed.

**Rulings waiting on the owner,** in the order they unblock work:

| Row | What | Unblocks | Recommended |
| --- | --- | --- | --- |
| R29 | the file verbs' nine decisions | five build pieces | as its report recommends |
| R14, R34 | the release, and how it reaches readers | a tag | section 4 |
| R27 | the Git kit's seven decisions | twelve pieces | its own report's answers; nothing found here changes them |
| R33 | whether drafts wait for R29 | one pass | wait |
| R22, R25 | Backup's shape, Atlas's pass | a pass each | after the file verbs |
| R20, B13 | a core tier of formats; pasted HTML | nothing in the queue | as the plan's defaults |

## 8. Rows added

| Row | Where | What |
| --- | --- | --- |
| B199 | Next | `check:tauri`'s stale Settings case |
| B200 | Next | the watch that "was not registered again" |
| B201 | Next | the guards that run only at night: `app.ts`'s size, the `invoke(` scan, the command list |
| B202 | Next | the notice-key test that reads a field chords no longer carry |
| B203 | Next | a reload that sets thirty blocks again for one appended line |
| B204 | Next | the columns never list a folder again |
| B205 | Next | what follows a file another program renamed: one owner, `files/moved.ts` |
| R33 | Next | the drafts design pass |
| S20 | Next | the trash, rename and delete spike on three systems |
| S21 | Next | a real-window check on macOS and Linux |
| F99 | Next | a Print command |
| R34 | Waiting on the owner | how a release reaches readers |
| F100 to F106 | Later | a first page, hyphenation by language, inert layout HTML, spell check, a second window, the Side's unbuilt uses, a check of names and roles |
| R35 | Later | the research's eleven other proposals, to decide |
| A3 | Housekeeping | the top-up rule and the queue's branch names |

R29's own row is changed by the design's pull request, not here.

## 9. What this report did not do

- **It built and fixed nothing.** Every cause in section 3 was read from the code and the logs, and the four test
  files were run; none was mended.
- **It did not open the app.** Every statement about what a reader sees is from the docs, the code and the tests.
- **It did not check the eleven red `ci` runs on `main` one by one,** only the causes the runs themselves recorded.
- **It did not measure speed.** The big-files rows (B58, L22, L23) are taken as the tracker states them.
- **It did not re-rule anything.** Where a ruled design looks improvable it says nothing; the rulings are the
  owner's.
- **Its counts are of 18 December.** `main` moved by about thirty pull requests that day, and a session was building
  F89 while this was written.

## Seen on the way

- The branch `agent/explorer-glance` is still on origin, eleven commits ahead, with its pull request closed. Its
  fixes are on `main` (section 1), so it can be removed.
- The week's first queue named six branches that never existed for pieces that had landed under other names; the
  rewritten table drops them (A3).
- `docs/releases/0.2.0.md`: "Linux has never been built" is no longer true.
- `STATE.md` on `main` is dated 10 December; the plan's pull request rewrites it.
