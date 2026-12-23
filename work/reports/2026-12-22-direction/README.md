# Where Marxy stands, and where to take it

Written 2026-12-22 from `main` at `9581ff9c`, in a cloud session with a full clone and no access to the owner's
machines. The owner asked for an analysis of the architecture, the line for 0.2, a plan for 0.3, a critique, a firmer
vision, an opinion on AI output and on platforms, a purge of old records, an evaluation of the automation, and a rewrite of
the README and the AI tooling. This is the analysis. The rewrite is on the same branch, `agent/direction`; what it changed
is in section 10. [handoff.md](handoff.md) has the next steps, for the session that goes on from here.

## Bottom line

- **The core is sound and the breadth is the risk.** Bytes, parser, sanitiser and shell boundary hold up. But in four
  weeks about 43% of the product's growth went to browsing files, git and kits, about 12% to the page, and nothing was
  aimed at the thing the owner mostly reads.
- **0.2 is five steps from a tag, and the first will not happen by itself.** The merge gate has not run since 20 December,
  and it could not read the override the owner gave from a cloud session, so #1101 waits for a person whatever `ci` says.
- **Restricting AI output was half right.** Keep "never say who wrote it" and "call no model". Drop the rest: 88% of the
  Markdown agents wrote here opens as an essay in a serif face, and the files, lines and commits it names cannot be followed.
- **The typesetter is weakest on exactly that text.** 3% of agent-written paragraphs are set worse than a browser would set
  them, and none of the literature is. It is one line of code.
- **"Every platform" and "not a file manager" are one decision.** Everything that needs the whole disk is what an iPad and
  a browser cannot have.
- **The automation works when the owner starts it.** Scheduled jobs account for 34 of 310 merged pull requests. All of it
  hangs on one PC.

## 1. Three decisions for the owner

| | Decision | If nobody answers |
| --- | --- | --- |
| A | **The line.** Marxy renames, moves on the same disk, trashes, and undoes each. It does not make folders or files, duplicate, delete for good or move between disks. Atlas (R25), copying places (R22) and the commit half of the Git kit (R27) are declined. This narrows #1067 from seven verbs to three | merging this branch adopts it; until then #1067 waits |
| B | **Let the gate and the build runs leave the PC** (section 7). A GitHub workflow that merges what an independent review and `ci` have passed, and a nightly cloud task that builds two pieces. This session's own safeguards stopped it from adding the workflow, because it merges with no person present: it needs the owner's yes | the gate stays on the PC, and nothing merges while that is off |
| C | **The purge** (section 8): 2,136 files leave `main` once 0.2.0 is out | nothing is removed |

## 2. 0.2: what is left

0.2 installs, opens files and loses nothing on three platforms. It is frozen: nothing below adds a feature.

| # | Step | Where it stands |
| --- | --- | --- |
| 1 | Merge #1101 (install steps, the LGPL text in the packages, no names or attribution). It replaced #1100 while this was being written | `ci` was queued at 13:34. It touches the owner's paths and has no review, so it needs the owner, or their override. The override given on #1100 never took effect: the gate last ran on 20 December, and a cloud session's footer below the marker hid it (mended on this branch) |
| 2 | Merge #1070 | `browser-nightly` has failed all 25 of its runs since 28 November, on four real reds that this fixes. Its approval is for an older head, and it touches `scripts/verify.mjs`, so it needs a second look and the owner. A release whose browser suite has never been green has not been tested by it |
| 3 | R38: a person runs the installed build on each system | not done. Ten minutes each: install; open by dialog and by double-click; edit, save, undo; let another program rewrite the file; close with unsaved text; restart; uninstall |
| 4 | A dry run of the release from `main` | `gh workflow run release.yml --ref main`, once 1 and 2 are in. The last one, on #1100, passed on Windows and Linux and never built the Mac app: GitHub had no macOS runner for 15 minutes and cancelled it |
| 5 | Tag, on a commit of `main` whose `ci` is green | the workflow refuses anything else. If macOS finds no runner the release stays a draft: rerun the failed job (`gh run rerun <id> --failed`), do not tag twice |

**Worth taking if it lands first:** the short-line fault (section 5). One line and a test.

**Not in 0.2:** #1073, #1067, #1087, #1089, #1091, #1006, #949. Close #1033: it plans a week that ends on the 25th.

**Known limits, for the notes:** a 1 MB Markdown file is slow to open; macOS and Linux have had no real-window check. Whether
choosing Light on Linux needs a relaunch is for the hand check to say: nothing records it.

**After the tag.** Unsigned builds cost more than they did: Homebrew set September 2026 as the date its own tap
disables casks that fail Gatekeeper ([Homebrew 6](https://brew.sh/2026/06/11/homebrew-6.0.0/)), and a tap of one's own now
has to be trusted by hand. On Windows, SignPath signs open-source builds free ([signpath.org](https://signpath.org/)) and Microsoft's
service is about $10 a month ([signing](https://learn.microsoft.com/en-us/windows/msix/package/signing-package-overview)).
Apple's needs a paid developer account. Worth settling for 0.2.1, not before.

## 3. Critique: what the last month bought

About 310 commits since 27 November: 111 fixes, 64 features. The fixes are good work, and the big-files work is the best of
it. The direction is the problem.

- **Growth followed the prototypes.** Of about 57 product features, counted by hand: 19 browse, manage or show the history
  of files; 12 are frame, kits, menus and keys; 12 make big files usable; 7 are the page. None is about reading what
  agents write.
- **The option writer sets the direction.** The owner took the recommended answer to 47 of the 48 design questions put
  since 12 December. The questions were good. But whoever drafts the options has been choosing what Marxy becomes, one
  reasonable step at a time, with no page that says no. `docs/direction.md` is that page.
- **The records outweigh the software's own documents.** 1.17 million words of Markdown are tracked, 64,000 of them the
  documentation. Fifteen paragraphs in `docs/` run past 300 words, and two past 1,000.
- **The release keeps waiting.** The version people can download is still 0.1.0, from October. Every week of 0.3 before 0.2 is out is a
  week of guessing.
- **The field filled up this year.** Readers for agent output now include [Meva](https://www.indiehackers.com/product/meva)
  (Tauri, three platforms), [MacMD Viewer](https://jacar.es/en/macmd-viewer-markdown-viewer-mac/) (paid, with a Claude Code
  plugin that opens each file as it is written), [mdlive](https://docs.rs/crate/mdlive/2.2.1) and
  [MD+HTML Reader](https://www.producthunt.com/products/md-html-reader). They compete on live reload and a clean render,
  which Marxy already has. In what I read of them, none offers exact bytes, staged edits, this range of files, or type that
  is set. That is Marxy's ground. They are ahead on being installed.

**The vision, said once:** Marxy is where you read what a machine wrote for you. It earns that by setting the page
properly, following what the page points at, showing what changed, and never touching a byte you did not touch.

## 4. Architecture

**Sound; leave it alone.** The buffer and `splice`; one parser and one sanitiser; provenance on every element; the command
and kind registries; `scope::check`; two shells behind one interface; the byte model as a page's geometry.

**Strained:**

| | 27 November | Now | Kept by |
| --- | --- | --- | --- |
| pairs of folders that import each other when the app runs | 43 | 56 | prose |
| imports from inside core, past its package | 459 | 557 | prose |
| `view/rendered-view.ts` | 3,092 lines | 3,279 | prose |
| code shapes that slow down on big files | 369 | 270 | a check with a count |
| window and document listeners nobody removes | 0 | 0 | a check with a count |

That table is the finding. Every rule that a check counts held or got better, and every rule that was only written down got worse,
though all of them are in the same file and every agent reads it. So this branch adds `check-coupling`, which holds the first
three where they are.

The knots have a price a reader pays. The front end starts from one chunk of 1,556 KB (547 KB compressed), spread evenly
over 627 modules: nothing can be left out of the first load, because everything reaches everything. Viewers, the Studio,
Settings and export are not needed to show a first page.

**Vectors, in the order I would take them:**

1. **Windowed pages** (E22, L22, L23). The one known limit in the release notes, and what every long transcript meets.
2. **Loosen the knots along the way.** Each bet leaves the folders it works in with lower counts. No separate structure
   project: Q2 to Q7 have waited a month, and none has closed.
3. **Split the first load,** once `viewers` and `studio` stop being reached from `commands` at start.
4. **A shell contract suite.** One set of tests that `shell/tauri.ts` and `shell/memory.ts` both pass, and a `Shell` that
   says what it can do. It is what lets a third shell exist.
5. **Core's public surface** (Q4), now that the count cannot grow.

**Gaps:** no real-window check outside Windows; 14 browser test files that fail on macOS WebKit (M4); no measurement of
opening a file on macOS; nothing tests an update from one installed version to the next.

## 5. AI output: is the restriction still a good idea?

Two rules stand behind it, and both are right. *Marxy never says who wrote a file* (October): a guess would be wrong often
and insulting sometimes, and it helps nobody read. *Marxy calls no model* (December): files are the whole interface.

A third thing grew around them, and nobody decided it: treating anything an agent would write as suspect ground. The detector
refuses any signal that smells of a tool, transcripts drop the model, times and tokens the file itself states, and no
feature in the last month was about this material.

**What that costs, measured on the 564 Markdown files agents wrote in this repository:**

- 497 of them (88%) are read as `article`: serif, old-style figures, the narrow measure. Two are read as `report`.
- A rule that looks only at shape (code spans, paths, tables, lists, headings) catches 402 of those 497 and one of the 40
  bundled literary files, which is itself a working document. It reads nothing about the author.
- 76% of the files name paths, 4,372 times; 17% name a line in a file; 24% name commits. In Read, none of it can be
  followed.
- A chat transcript's tool calls are dropped (B153, filed as cosmetic).
- Of 26 one-file HTML pages that agents made here, 16 show almost nothing in Marxy, because they need their scripts.

**The type itself.** The line breaker caps how bad a line can be, as TeX does. Once a line is less than about two thirds full it
costs the same however empty it is, so two words on a line are as good as twelve. Prose never reaches the cap. Text full of long code spans does.

![A list item in Marxy whose first line holds two words, because a long code span follows](short-line.png)

| | Paragraphs | Set worse than plain wrapping | Lines over half empty |
| --- | --- | --- | --- |
| agent-written, as it stands | 12,666 | 384 (3.0%) | 782 |
| agent-written, without the cap | 12,666 | 0 | 285 |
| bundled reading pieces, either way | 155 | 0 | 1, then 0 |

`short-lines.mts` beside this report reruns it. The mend is in `badness()` in `packages/typeset/src/ragged.ts`. I tried it
and put it back: the item above sets as it should, and one test fails, the one in `ragged.test.ts` that names the cap.

**So:** keep the two rules, and design for the shape. That is the first bet of 0.3.

## 6. Platforms, and the typesetter by itself

**The order is desktop, then a browser build, then the iPad.** The November spike booted the app over a browser's folder
access with nothing changed above `shell/` (the branch is lost, the report is kept). So the page is ready to travel, and
what holds it back is whatever assumes the whole disk. In the last month that part grew fastest: the shell went from 41 to
46 methods and from 57 to 64 commands, mostly for browsing and history. From here, each design says what the feature does
with one granted folder.

**The typesetter as a package is small and possible.** Bundled alone it is 95 KB (45 compressed), 62 of it hyphenation
patterns. On a page of plain prose in Chrome 159 it cuts the raggedness of the right edge from 2.8% of the measure to 1.7%,
and the worst line from 22% empty to 9%. Chrome's own `text-wrap: pretty` mends last lines and leaves the rest; Safari's
looks at the whole paragraph; Firefox has none ([support](https://caniuse.com/mdn-css_properties_text-wrap_pretty)). So
there is a real gain in Chrome. Three ties to Marxy have to go: it only sees elements that carry `data-marxy-s`, it needs
three rules from `base.css`, and it speaks English only.

**An extension that sets live pages would break them.** I ran it over a React 19 page whose paragraphs mix text and code,
as chat pages do. The paragraph stopped updating, and then React threw `NotFoundError` and took the page down. On a copy
drawn beside the page, everything worked. An extension therefore has to be a reading view, which means core, theme and
typesetter together: the browser build in a tab. It also needs a switch that each person turns on by hand before it may see
local files ([Chrome](https://developer.chrome.com/docs/extensions/mv3/declare_permissions)).

**Recommendation:** not in 0.3. Build the browser version in 0.4 and give an extension one week after it. Drop it if a
drawn copy of a chat page is not plainly better than the page.

## 7. The automation

**What works.** Independent review on another model. A gate made of rules, not judgement. Checks that count. About 310 merged
pull requests in under four weeks and one revert.

**What does not:**

| Finding | Evidence |
| --- | --- |
| the schedule is not where the work happens | of 310 merged since 27 November: 130 from runs the owner started, 102 with no marker (63 before the automation began), 34 from scheduled jobs |
| the schedule is slow | a night's pull request waits a median of 48 hours to merge, one from a run the owner started 1.6 |
| it stops with one PC | no tick, run or dashboard since 20 December 19:30. Before that most scheduled runs ended early: budget, the owner at the machine, a red `main`, an empty queue |
| nothing open can merge | I ran the gate over the ten that were open at noon: five conflict with `main`, four are drafts, three touch the owner's paths, the plan is stale, and most approvals are for an older head. None passes |
| finding outruns fixing | the tracker went from 26 rows to 188. 92 are bugs, 69 of those S3. Four hunts in ten days added 104 rows |
| the instructions had drifted | an expired budget rule in two places; one skill told agents to merge while the others forbid it; a queue of 41 where the guide says seven |
| the instructions were long | 19,556 words of guides, skills and briefs. It is about 9,100 now |

**Recommendations, in order:**

1. **Move the gate off the PC** (decision B). It now speaks GitHub's REST API, so it runs from any clone: that is how I ran it.
   The workflow would run `auto.mjs merge` when `ci` finishes, when `inkstrata` comments, and twice an hour. It would start as
   a dry run and merge only once the owner sets a repository variable and adds a token scoped to this repository. The
   workflow's own token will not do: GitHub starts no workflow for what it does, so `main` would stop being tested.
2. **Build in the cloud.** Claude Code's cloud tasks run on a schedule or on a pull request event with every machine of the
   owner's off, use the repository's own skills, and spend the same plan
   ([docs](https://code.claude.com/docs/en/routines)). They are still a research preview. One task a night running the
   `build` skill as the `cloud` job for two pieces, and one started by each new or updated pull request running the
   `review` skill on another model, replace most of what the PC does. Runs are Linux only.
3. **Leave the PC what only it can do:** the nightly with `check:tauri` and the install check.
4. **One goal a week, twelve pieces at most, sized by what landed.** An S3 row four weeks old is built or deleted.
5. **No hunts until fewer than 40 bug rows are open.** The code enforces it on this branch.
6. **At most three questions at a time,** and only the four kinds `docs/direction.md` names.
7. **When a rule keeps being broken, write the check.** Do not write the rule again in bolder type.

## 8. The purge

**Yes, and set the bounds first,** which `docs/direction.md` (what Marxy is for) and `docs/decisions.md` (what is settled, one
line each) do. The rulings lived in ten reports and the tracker; the 75 numbered records live only at a tag, and hundreds of
lines still cite them.

I tried it in a scratch copy. Removing the audit of the old architecture, the fetched sources and fact-checks of three research
folders, and every run before 11 December takes out **2,136 files, 720,000 lines and 27 of 105 MB**. All repository checks and
script tests still pass, `pnpm work todo --check` agrees, and three links break: one row in `docs/README.md`, one in
`docs/research/large-files`, one in an old report.

```bash
git rm -rq docs/research/audit-2026-10 docs/research/{large-files,mobile,windowed-pages}/{sources,verify} \
  work/runs/2026-11-* work/runs/2026-12-0* work/runs/2026-12-10*
```

- **Wait for #1101,** which edits files in those folders, and for the 0.2.0 tag, which then holds everything removed.
- **Keep** the four syntheses, the Reader Typography Handbook, `windowed-pages/probes` (W12 uses it), and the last two hunts.
- The `sources` folders hold 531 saved copies of other people's web pages, in a public repository under the MIT licence. That
  is a reason to remove them beyond size. Links and dates are enough for a source.

## 9. 0.3: the best place to read what agents write

Three bets; `docs/direction.md` has the test each must pass. Rows marked *new* are to be added once #1101 and #1091 have
landed, with the next free ids.

**1. Reports read as reports**

| Row | Piece | Size |
| --- | --- | --- |
| *new, S2* | A line of a paragraph that holds a long path or command is left nearly empty: `badness()` stops growing past TeX's cap (`packages/typeset/src/ragged.ts`) | S |
| *new* | Dense working text is read as a `report`: the shape rule of section 5, no word list, held by a test over agent-written fixtures and the bundled literature | M |
| *new* | A path, a `path:line` or a commit in the text opens what it names, in the Side; one that names nothing says so. Extends `pathMentions`, and lifts the refusal of targets that are not Markdown | M |
| B153, raised to S2 | A transcript shows its tool calls | S |
| *new* | Metadata shows the model, times and tokens a transcript states | S |
| *new* | A page that another program rewrote shows what changed, from the copy kept before the reload | M |

**2. Pages that run:** F71 (Run) with F72 (Lockdown) in the same release, on the sealed frame the December spike proved on
Windows and macOS. F73 (console) and F74 (kept state) follow. Run online does not come in 0.3.

**3. Big pages open at once:** E22, then L22 and L23, then B58.

**Groundwork:** the shell contract suite, and S17's web build as its first user, on a branch, to learn what breaks.

**Declined or parked with this plan:** R25, R22, F38, the commit half of R27, and R29 cut to three verbs.

**Order of the first two weeks:** the short line; the purge; `report` detection; followed paths; F71 with F72 behind it; E22.

## 10. What this branch changes

| | Was | Is |
| --- | --- | --- |
| `README.md` | 836 words, a catalogue | 610, with a picture; the install steps are #1101's |
| `docs/direction.md`, `docs/decisions.md` | in ten reports and a tag | two pages. The first waits for the owner by CODEOWNERS |
| `AGENTS.md` | 2,012 words | about 1,000 with #1101's rules on names in it, and seven files in `.claude/rules/` that load with what they cover |
| skills | eight, 13,256 words | five (`build`, `review`, `plan-week`, `hunt`, `ask`), about 5,000 |
| `docs/working.md`, `scripts/auto/README.md` | 7,218 words | 3,115, true as of today |
| `check-coupling` | | new: the counts of section 4 may shrink and not grow |
| the gate | spoke GraphQL, which a cloud session is refused | REST, tried on the ten open pull requests |
| the gate's marker | a cloud session's footer hid it | read above that footer, and above nothing else |
| hunts | whenever rows ran low | none while 40 bug rows are open |
| the December boost | expired, still in the code | removed |

#1101 went into `main` on 23 December, merged by the gate on this branch, and the branch now stands on it.

**Read closely:** `scripts/auto/lib/merge-policy.mjs` decides what may merge. It accepts one thing more: an override above a
cloud session's footer. After the review it also holds on three things it let pass: a second `ci` that has not passed, a
CHANGES verdict edited in after an approval, and a commit status of `error`.

**After it merges,** the desktop app's scheduled tasks need new prompts: "Use the build skill as the night job", and the same
for the day job. The old prompt names a skill that is gone.

## 11. What I did not check

- The real window on any system, the browser suite, WebKit, and `cargo test`. Here typecheck, lint, the repository checks and
  the core, theme, typeset and script tests pass on `main`; the WebKit ones among them skip. `hostile-input.test.ts` was red once
  under load and passed alone.
- The gate's merge call itself. I ran it dry only; it merged #1101 the day after.
- The short-line count uses font advances without kerning, at one size and measure. In the app I saw the fault once in the
  32 paragraphs on screen of one file, and a milder case in another.
- The purge was tried on `main` without #1101.
- Other readers are described from their own pages. I installed none.
- How the owner's machines are set up, beyond what the repository says.
