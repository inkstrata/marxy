# The Git kit: read what changed, commit it, and never let git write a file

Written 2026-12-12 on Osiris, from `main` at `91504536`. A design, not a change: nothing in `apps/`,
`packages/` or `docs/` moves in this pull request. `PROMPT.md` beside this file is the request.
`prototype.html` is the kit to click through (open it in any browser; it is one file and loads nothing), and
`check.mjs` clicks through it and checks what it says. The four pictures are of the prototype.
`probe-write.sh` is the experiment the engine rests on, with its output in `probe-write.out.txt`;
`time-git.mjs` timed the engine on this repository (`time-git.out.txt`). `page.mjs` builds this report as one
HTML page with the prototype in it.

## Bottom line

- **A reader's git, in four verbs.** See what changed since the last commit, read each change as a diff, commit
  the files you tick with a message, and take that commit back. Local only: no fetch, pull or push, by the
  no-network rule.
- **The rule that shapes it: git writes the repository; only Save writes your files.** The kit never lets git
  write a file: no checkout, switch, stash, merge or reset. Going back to the committed version of a file is an
  unsaved change like any other: one undo, a copy in Versions, written by Save (section 2).
- **Ticks, not staging.** In Marxy *staged* already means unsaved, so a file is *ticked* into the commit. Ticks
  are Marxy's own, and nothing is written to the repository until Commit, as nothing is written to a file until
  Save. Commit takes each ticked file as it is on disk: exactly `git commit -- <files>` (decision 1).
- **The engine is git itself, kept away from the repository's settings.** Every command that reads your files or
  the index runs against a small git folder of Marxy's own that borrows the repository's index and objects: the
  *shadow*. The repository's `config` is never read by those commands, so no filter, hook, file monitor or
  signing program it names can start. On a test repository that names eighteen programs and nine hooks, `status`
  and `add` still start two of them under the guard the git spike settled; through the shadow no command starts
  any, and the answers match git's own (section 7).
- **It costs what git costs.** Status of this repository (5,309 files) takes 54 ms through the shadow against
  69 ms for git itself; a commit of three files takes 0.3 s.
- **The probe found a hole in History's guard (F32, queued this week).** In a partial clone, reading a file as it
  was committed fetches it, over the network, and can run a program the repository names. Two environment
  settings close it; pull request #959, small and separate, amends the row (section 8).
- **Your git signs every commit, so signing belongs in the first commit Marxy makes.** It would sign as your git
  does, taking the key, format and program from your own settings and never from the repository's (decision 2).
- **Hooks never run.** A commit from Marxy skips a repository's pre-commit checks; the panel names the hooks it
  is not running (decision 3).
- **Twelve pieces, three of them in Rust and yours to merge.** The first four make the kit useful (section 11).
  Seven decisions are yours (section 12).

## 1. What it is for, and what it leaves out

Four questions, in the first version:

| The reader asks | The kit answers with |
| --- | --- |
| What changed? | the files that differ from the last commit, and each one's diff on the Compare page |
| Commit it. | a tick on each file, a message, Commit |
| Take it back. | the commit just made, undone; one file, restored as it was committed |
| Where am I? | the repository, the branch, the last commit, how far ahead of what your git last fetched |

Later, on the same engine: what this branch changed since it left `main` (an agent's work, read with notes and
answered from the Reply page), recent commits, a branch started here, the repository's other worktrees, and part
of a file in a commit.

| Never | Why |
| --- | --- |
| fetch, pull, push, clone | no network |
| checkout, switch, merge, rebase, stash, reset to another commit, clean | git would write or delete your files |
| hooks, filters, diff and merge drivers, editors, pagers, credential helpers | nothing a repository names is run |
| amend, a commit on no branch, a repository's first commit, concluding a merge | each has a trap; kept out of the first version |

## 2. The rule: git writes the repository, only Save writes your files

A folder under git holds two kinds of bytes, and Marxy has made promises about one of them: "Nothing is written
until Save", saves are atomic, and Versions keeps a copy first. The kit keeps those promises by giving each kind
one writer.

| Bytes | Written by | When |
| --- | --- | --- |
| your files | Marxy's Save | when you save |
| the repository: objects, the index, the branch | git, started by Marxy | at Commit, and at "take it back" |
| neither | reading | never: status runs with `--no-optional-locks`, so git does not even refresh its own cache |

What follows:

- **Discard is an edit.** `x` on a row takes the committed bytes into the document as one unsaved change. Undo
  takes it back, the Changes page shows it, Save writes it and Versions keeps what was there.
- **No switching.** Moving to another branch rewrites files, so it stays in git, or in another worktree. Starting
  a branch at the commit you are on moves no file and is in (a later piece).
- **One moment of writing.** With ticks kept by Marxy, a session in the panel leaves the repository untouched
  until Commit. That is the same shape as Save, and it is why a commit cannot pick up an older version of a file
  than the one the diff shows.
- **Safe beside an agent.** A commit takes only the ticked files, so it never sweeps in what another program
  staged in the same folder, and its last step is refused if the branch moved meanwhile.

## 3. The places

| Place | What the kit puts there |
| --- | --- |
| Rail | a button behind the proposal `git` (off by default); its badge counts the files ticked |
| Drawer | the Git panel: repository and branch, the message's first line, changed files with a tick each, the last commit |
| Page | the file under the cursor, as always; the commit page (section 5) |
| Side | the Compare page for a row: the last commit beside the file |
| Foot | nothing |
| Lists | commands in the Line; a spine mark for lines changed since the last commit; notices; a branch chip later |

![The Git panel: seven changed files, two ticked, a message in the field; the file under the cursor on the Page, its changed lines marked on the spine](panel.png)

**The panel** has the shape every panel has: a head, a field, rows, a foot of verbs.

- **Head:** *Git*, then `<repository> · <branch>` and, when it is so, `3 ahead`: commits your git has not seen on
  the branch's upstream, as of its last fetch. Two buttons: *Commit…* opens the commit page; a menu holds what is
  rare (start a branch here, this branch since main, other worktrees, copy the branch's name).
- **Field:** the message's first line. `/` goes to it. Enter commits when a file is ticked and the line is not
  empty; Mod+Enter opens the commit page with the line carried over, for a longer message.
- **Under the field, one line:** `2 of 7 in the commit` and who commits: `as <name> · signed`.
- **Rows:** one list of changed files, by path. The name, its folder dimmed, and at the right one faint word when
  there is something to say: `new`, `gone`, `moved`, `conflict`, `filter`, `submodule`. A plain change has no
  word. A file with unsaved changes in Marxy carries the dot it carries everywhere, and is listed even when the
  file on disk is as committed. A new folder is one row until it is opened.
- **The last commit**, under its own caption: `7c1d2e9 Add the chapter on winds · yesterday`. After a commit made
  here this is the row that takes it back.
- **Foot:** the verbs for the row under the cursor.

| Key | On a file | On the last commit |
| --- | --- | --- |
| Space | tick it into the commit, or out | |
| `o`, `l` | open it | read it (a later piece) |
| `O` | open it beside | |
| `~` | compare with the last commit, beside | |
| `x` | restore as committed, as an unsaved change | |
| `u` | | take it back, when it was made here |
| `c` | copy the path | copy its id |
| Enter | the row's verbs as a menu | the same |

No key here is new to a panel: Space ticks, `~` compares and `x` discards in Places and Versions today, and `u`
undoes in Transforms.

**Words.** Git's own words stay out of the window where Marxy has a word already.

| Git says | Marxy says | Why |
| --- | --- | --- |
| staged, the index | in the commit; a file is *ticked* | *staged* means unsaved in Marxy |
| the working tree | your files, the folder | |
| HEAD | the last commit | |
| untracked, deleted | new, gone | one faint word on a row |
| `checkout -- <file>`, discard | restore as committed | Versions' word; it is an unsaved change |
| `reset --soft HEAD~1` | take the commit back | |

**The rail.** The button is the tenth when Notes is on, and Alt+1 to Alt+9 follow the rail as drawn, so the tenth
place takes Alt+0 (decision 7). Switched off, the button, its chord and its commands are gone, as with Notes.

**On the page.** A file open from a repository carries a mark on the spine beside each run of lines that differs
from the last commit: a new kind in the spine's registry, fainter than the mark for unsaved lines. Marxy makes it
with its own diff, once per version of the bytes, after the page is drawn.

**Compare** is the page that exists: what was compared with what, the counts, one diff, changed words marked. The
left side is the file as committed, in the form a checkout would give it (line endings as your settings ask); the
right is the page as it stands, unsaved changes included. A new file opens instead; a file that is gone opens as
it was committed.

![The Compare page in the Side for the row under the cursor: the last commit beside the file, changed words marked](compare.png)

## 4. The commit

**Ticks.** Three states: out, in, and *part*. A file is in part when git already holds a staged version of it
that differs from the file on disk (someone ran `git add`, then the file changed again), and later when only some
of its changes are ticked on the commit page. Space goes in, then part where there is one, then out. What was
staged with git before the panel opened starts ticked, because a plain `git commit` would take it; unticked, it
stays staged in git, outside this commit.

**What Commit takes.** For each ticked file, the bytes on disk at that moment, cleaned by git as `git add` would
(line endings by your settings and `.gitattributes`). For a file in part, the staged version. A ticked file that
is gone is removed; a ticked new folder brings every file in it that is not ignored. This is
`git commit -- <files>`, and the probe holds the two side by side: the same tree, the same status afterwards, a
clean `fsck`, and the reflog line git itself would write.

**Unsaved changes.** A commit takes saved bytes. When a ticked file has unsaved changes, Commit asks, as a
notice that needs you and never a dialog: *Save and commit*, *Commit what is saved*, or leave it.

**Afterwards.** The committed files leave the list, the message is cleared, and a notice says `Committed 2 files
to main · 3f9c2ab`. The last-commit row now shows that commit.

**Take it back.** `u` on that row, while four things hold: the commit was made in this window, it is still the
branch's tip, the branch's upstream as last fetched does not contain it, and no merge or rebase is under way.
The branch goes back one commit, by the same compare-and-swap that made it. Nothing on disk changes; the files
return to the list ticked, and the message returns to the field. The commit itself stays in the repository's
reflog. There is no amend in the first version: taking back and committing again is the same act.

**Restore as committed.** `x` on a changed file. Offered only where the round trip is exact: the committed bytes,
turned into their checkout form and cleaned again, give the same object (true of every plain, CRLF and binary
file in the probe; false, by design, for a file behind a filter Marxy does not run). A new file has no committed
version, and Marxy deletes nothing.

## 5. The commit page

The Changes page's twin: where that page shows the patch saving would make, this one shows the commit committing
would make. An app page, `marxy:commit`, with a tab and Back like any page.

![The commit page: who commits and where, what is not run, the message, and the patch of the ticked files](commit-page.png)

- **The bar:** *Commit 2 files*, *Copy the patch*; at the right, the branch and who commits:
  `to main · as Ada Reed · signed with your key`, or `unsigned`, with the address after the name.
- **What Marxy is not doing,** one line each, only when true: the hooks this repository has and that none is run;
  the files kept by a filter and left out; the ticked files with unsaved changes.
- **The message:** its first line and, under a blank line, the rest. Edited as a block is edited (`e`, or
  Mod+Enter). Marxy trims trailing space and blank lines at the ends and changes nothing else: a line that starts
  with `#` stays. A first line past 72 characters gets a faint count.
- **The patch:** each ticked file under its path, drawn by the patch reading that exists. Unticked files are not
  here. `t` on a file's heading takes it out of the commit. In a later piece each change in a file gets its own
  tick, with the same key: `t` ticks what is under the cursor, as it ticks a task.

Commit is the bar's button and a command in the Line. It has no chord of its own.

## 6. What it says when it cannot

One line in the panel, in place of the rows or above them. The kit never guesses and never overrides.

| When | The panel says | What still works |
| --- | --- | --- |
| the file in front is in no repository | No repository here. | |
| git is not on this computer | Git was not found. | |
| git refuses the repository (another account's) | This repository belongs to another account. Git will not open it, and Marxy does not override that. | |
| the folder, or a folder its `.git` file names, is on a network | On a network volume. Not opened with git. | |
| a `.git` file names a folder that does not name it back | Its `.git` points at another repository. Not opened. | |
| its settings pull in another file | Its settings include another file. Not opened with git. | |
| it borrows another folder's objects, or uses an extension Marxy does not know | Uses `<what>`. Not opened yet. | |
| no commit yet | No commit yet. Make the first one in git. | the list |
| on no branch | On no branch, at `7c1d2e9`. | everything but Commit |
| a merge, rebase, cherry-pick, revert or bisect is under way | A merge is under way. Finish it in git. | reading: rows, Compare; conflicts first |
| a file is kept by a filter (LFS) | the row's word is `filter`; no tick | open |
| a submodule is at another commit | the row's word is `submodule`; no tick | |
| this clone does not hold the committed version | Not on this computer. | the other rows |
| another git holds the index | Git is busy here. Nothing was written. | try again |
| the branch moved during a commit | The branch moved. Nothing was committed; your files stay ticked. | commit again |
| the key did not sign | Your key did not sign. Nothing was committed. | |
| status takes over a second | A large repository: refreshed when you ask. | everything |

![A merge under way: the panel reads, lists the conflict first and offers no tick](states.png)

## 7. The engine: git on a shadow

Marxy keeps using the git on the computer, as the spike settled for History. What changes for writing is how git
is started.

### Why the spike's guard is not enough here

The spike hardened three reads by overriding, one by one, each setting known to start a program. That list
cannot be finished for commands that read your files, because a filter is named in `.gitattributes` and defined
under any name the repository likes. The probe plants such a repository and records what starts.

| What the kit would ask | A terminal's git starts | Under the guard, write-side settings added | Through the shadow |
| --- | --- | --- | --- |
| `status` | clean filter, long-running filter, file monitor | clean filter, long-running filter | nothing |
| `add`, `update-index` of a path | clean filter, long-running filter, file monitor | clean filter, long-running filter | nothing |
| `hash-object` of a path | clean filter | clean filter | nothing |
| `cat-file --filters` (a file as a checkout would give it) | smudge filter | smudge filter | nothing |
| `diff` | clean filter, long-running filter, file monitor | clean filter, long-running filter | nothing |
| `read-tree`, `write-tree`, `update-index --cacheinfo` | file monitor, a hook | nothing | nothing |
| `commit-tree` | nothing | nothing | nothing |
| `commit-tree -S` | the signing program | nothing (and no signature) | nothing (and no signature) |
| `log`, `rev-list`, `ls-tree`, `diff-tree`, `merge-base`, `cat-file` of an object | file monitor on one | nothing | nothing |
| `git commit` | filters, file monitor | clean filter, long-running filter | never used |
| `checkout`, `restore`, `stash` | filters, hooks, file monitor | a filter | never used |
| `update-ref` (the one write to the repository's own folder) | a hook | nothing | not run there |
| `rev-parse`, `symbolic-ref`, `for-each-ref`, `worktree list`, `config --list` | nothing | nothing | not run there |

Three more ways were weighed.

| Way | Verdict |
| --- | --- |
| the guard alone | starts the repository's filters on `status` and `add` (above) |
| the guard, plus every filter and driver found by listing the settings, each set to nothing | started nothing in the probe, but it is a list of what to forbid, read from the settings it distrusts; a new kind of driver in a future git is a hole |
| a git library in Rust (gitoxide) | no process at all, but its own status page leaves adding to the index and signed commits unchecked and its API unsettled; a large dependency for the allow-list |
| **the shadow** | the repository's settings are not read, so there is nothing to forbid; git's own code does the work |

### Three ways git is started

| Way | Used for | Started with | Reads the repository's settings |
| --- | --- | --- | --- |
| **A, the shadow** | all that reads your files, the index or objects: `status`, `ls-files`, `check-attr`, `cat-file`, `hash-object`, `read-tree`, `update-index`, `write-tree`, `commit-tree`, `log`, `rev-list`, `diff-tree`, `merge-base` | an empty environment, then: the path, a temp folder of Marxy's own, `GIT_DIR` (the shadow), `GIT_WORK_TREE`, `GIT_INDEX_FILE`, `GIT_OBJECT_DIRECTORY`, `GIT_NO_LAZY_FETCH=1`, `GIT_ALLOW_PROTOCOL=none`; no settings of the machine or the reader | never |
| **B, the repository, guarded** | what only the repository can answer or hold: `rev-parse` (is it one, may I open it, where HEAD is), `symbolic-ref`, `config --list --show-scope` (settings, as data), `for-each-ref`, `worktree list`; and one write, `update-ref` | the spike's guard; the reader's own settings visible to the `config` listing alone | as data; none of these started anything in the probe, guarded or not |
| **C, signing** | the `commit-tree -S` step, when the reader's git signs | A, plus the reader's home and agent socket, with the format, key and program from the reader's own settings passed by name | never |

**In the shadow:** `HEAD` (the commit id the repository's HEAD names), a `config` Marxy writes, copies of the
repository's `info/exclude` and `info/attributes`, and a scratch index for the commit. A few kilobytes per
repository in Marxy's data folder, and no objects. `.gitignore` and `.gitattributes` in the folder apply as they
always do: they are data. An attribute may still name a filter; in the shadow that name has no program behind
it, so the file passes through untouched, and the kit lists such a file without offering a tick.

**Settings handed to the shadow, as data.** Left out, each of these makes git answer wrongly, and the probe shows
how.

| Setting | Taken from | Without it |
| --- | --- | --- |
| `core.autocrlf`, `eol`, `safecrlf`, `ignorecase`, `filemode`, `symlinks`, `precomposeunicode`, `longpaths` | the repository's effective settings; each a yes, a no or one of a few words, checked | nine wrong lines of status on the test repository, and a commit that stored CRLF endings |
| the object format | `rev-parse` | a SHA-256 index is misread, silently |
| your ignore file (`core.excludesFile`, or the default one) and attributes file | your own settings only | files you ignore everywhere show as new |
| name and address | effective settings, the repository's own included; passed in the environment | |
| never handed over | anything naming a program; `core.protectNTFS` and `protectHFS` (git's defaults stay); the repository's own `core.excludesFile`, `attributesFile`, `worktree`, `hooksPath` | |

One listing in way B, `config --list --show-scope`, says where each value came from, so "the reader's own" is a
fact and not a guess: a conditional include in your settings, the usual way to keep two identities apart, is
honoured and arrives marked as yours; a value from the repository's file arrives marked as its own.

### Does git through the shadow say what git says?

- **Status:** identical on the test repository (changed, staged, both, gone, renamed, new, ignored two ways,
  CRLF under autocrlf, an executable bit, a case rename, spaces and accents in names), in a linked worktree, and
  on this repository. The one difference: a file behind a filter may read as changed when only its dates are.
- **The commit:** the same tree as `git commit -- <files>` on a twin of the repository; the same status after.
- **Other shapes, all the same:** no commit yet, SHA-256, reftable, a split index, a sparse checkout (its skip
  marks survive a write), a sparse index, a stopped merge, borrowed objects, git's built-in file monitor (a
  write through the shadow drops the monitor's note in the index; git's next status puts it back).
- **A submodule** needs one flag. Status starts a second git inside each submodule, and that one reads the
  submodule's settings: its file monitor ran, shadow or not. With `--ignore-submodules=dirty` nothing runs, and
  a submodule at another commit is still reported.

### Before any git process

File reads only, in this order. A refusal is a line in the panel (section 6).

1. The folder is on a local disk, and so is every folder a `.git` file or `commondir` names.
2. `.git` is a folder, or a file naming a folder that names this one back: a linked worktree. The probe built a
   folder whose `.git` file names somebody else's repository; a plain `git add` there wrote that repository's
   index.
3. The repository's `config`, and `config.worktree`, hold no `[include]` and no `[includeIf]`. Way B would follow
   one wherever it points (the probe shows it followed; that it could point at a server is inferred, not tried).
4. No `objects/info/alternates`, and no extension outside the ones this design names. The first version says no
   rather than half-understand.
5. Then `rev-parse`, in way B: git itself refuses a repository owned by another account, and Marxy never sets
   `safe.directory`. The folder git calls the top must be this folder.
6. Files git leaves while it is mid-operation (`MERGE_HEAD`, `CHERRY_PICK_HEAD`, `REVERT_HEAD`, `BISECT_LOG`,
   `rebase-merge`, `rebase-apply`) put the kit in reading only.
7. The hooks folder is listed, by name, to tell the reader what is not run.

### The commit, step by step

| # | Step | Way | Writes |
| --- | --- | --- | --- |
| 1 | `read-tree <last commit>` into a scratch index | A | Marxy's scratch file |
| 2 | `update-index --add --remove -z --stdin` with the ticked paths, on the scratch index | A | objects for the new contents |
| 3 | `write-tree` | A | tree objects |
| 4 | `commit-tree <tree> -p <last commit>`, the message on standard input, who and when in the environment | A, or C | the commit object |
| 5 | the same `update-index` on the repository's index | A | the index |
| 6 | `update-ref -m "commit: <first line>" HEAD <new> <old>` | B | the branch, and its reflog |

Steps 1 to 4 write objects nothing points at; stopping there leaves the repository as it was. Step 5 is before
step 6 so that a busy index stops the commit before the branch moves. Step 6 names the commit the branch must
still be at: if another git committed meanwhile it refuses, and what is left is files staged in git, which the
panel shows as ticked. Taking a commit back is step 6 run the other way.

A part of a file (later) needs no `git apply`: Marxy builds the text from its own diff, `hash-object -w --stdin
--path` cleans and stores it, and `update-index --cacheinfo` names it. Both ran clean in the probe.

### Signing

`commit-tree` signs only when told to, whatever `commit.gpgSign` says: the probe's commit had no signature until
`-S` was passed. So signing is Marxy's choice to make, and the proposal is to make the choice git would:

- **Whether, how and with what** come from your own settings (machine and user, includes followed): `commit.gpgSign`,
  `gpg.format`, `user.signingKey`, and the program, yours or git's default for the format.
- **The repository's settings cannot** switch signing on or off, pick the key or name the program.
- **It is passed by name:** `-c gpg.format=… -c user.signingKey=… commit-tree -S`, in way C. The probe signed
  that way with an SSH key made for the test, and `git verify-commit` called the signature good.
- **It never prompts.** A key that needs a passphrase and no agent fails, and nothing is committed.
- **Two things the empty environment must add:** a temp folder both git and the signing program can find (the
  first try failed without one), and the agent's socket where the system uses one.

### What it costs

On this repository, 5,309 files, Windows, each figure the median of nine runs started as Marxy would start them.

| | ms |
| --- | --- |
| a git process that does nothing | 38 |
| status, git itself | 69 |
| status, through the shadow (the same bytes out) | 54 |
| where am I (`rev-parse`) | 48 |
| one file as committed (`cat-file --filters`) | 39 |
| which of 200 rows a filter keeps (`check-attr`) | 49 |
| forty commits of the branch (`log`) | 59 |
| a commit of three files, all six steps | 302 |

A refresh is one status, debounced, when the files or the repository's index, HEAD or refs change: a watch, never
a timer. Nothing runs for a repository no panel or page is showing.

### In the code

- **One owner:** `src-tauri/src/git.rs` holds the finder, the three ways, the pre-flight and the shadow.
  History's finder and guard move in when it lands; there is no second copy.
- **Verbs, not arguments.** The front end sends a verb and paths; argument vectors are fixed in Rust, as the
  spike required. Paths are checked against the scope like any path.
- **`Shell` methods,** both implementations: open (pre-flight and facts), status, a file as committed, commit,
  take back, the last commits, watch. The memory shell gets a small model repository, and one table of scenarios
  is run against both.
- **The probe becomes a test:** each part of `probe-write.sh` as a Rust test that fails on any marker, the
  hostile repository first. CI has git.
- **Docs in the same changes:** `docs/using-marxy.md` (the panel, the proposal), `docs/keys.md`,
  `docs/data-on-disk.md` (the shadow), `docs/desktop-shell.md`.

## 8. For History (F32)

History is piece 11 of this week's queue and is not started. Three findings touch it.

1. **A hole, with a two-line cure.** In a partial clone (`git clone --filter=blob:none`) old file contents are
   not on the disk. `cat-file` then fetches them: from the real remote, over the network, with no hostile setting
   needed. With one, the repository names the program that answers (`remote.<name>.uploadpack`), or makes the
   remote itself a command; both ran under the spike's guard. `GIT_NO_LAZY_FETCH=1` (git, since 2024) and
   `GIT_ALLOW_PROTOCOL=none` (older gits too) each stop it, and git then says the object is not there, which
   History can say in turn. Pull request #959 amends the row, separately from this design, so the piece can be
   built before the design is ruled.
2. **Two pre-flight checks apply to reading too:** a `.git` file that does not name its folder back (History
   would show another repository's past as this folder's), and an include in the repository's settings.
   Offered, not required: neither starts a program.
3. **When the kit's engine lands,** History's three reads move onto the shadow. Its guard list stays, as belt
   and braces, and its CI probe gains the partial-clone, submodule and lure cases.

## 9. What changed from the sketch of 4 December

The kits design drew Git in one table and one picture (`../2026-12-04-mods/`, section 7). This design keeps its
places and changes the rest.

| The sketch | Now | Why |
| --- | --- | --- |
| two sections, Staged and Not staged | one list, a tick on each row | rows do not jump, and *staged* is taken |
| `s` stage, `u` unstage | Space | the key that ticks in every panel |
| `x` discard | `x` restore as committed, an unsaved change | git writes no file |
| the badge counts changed files | the badge counts ticked files | the frame's rule: a badge is for what the reader made |
| the message at the foot | the field at the top, and a page | a panel's field is above its rows; a message needs room |
| Stage and Discard buttons on the diff | the Compare page as it is | one diff drawing; verbs belong to the panel's foot |
| "a Rust command" | the shadow, three ways, a pre-flight | the probe |
| a branch chip in the head | later | the head's chips are a fixed pair today; a registry comes first |

## 10. Defaults I chose

Say so and any of them changes.

- Ticks last as long as the window and are written nowhere.
- The list holds what git calls changed, plus open documents with unsaved changes. No line counts on rows.
- A new folder is one row. Opening it lists its files.
- Compare shows the page as it stands, unsaved changes included; the commit page shows exactly what Commit takes.
- Taking back is offered for a commit made in this window only, and never for a repository's first.
- A repository git calls another account's is refused even if your own settings list it as safe: the spike's
  strictness, kept. Honouring your own list is a later row if it bites.
- A filter-kept file and a submodule's new commit are shown and never committed.
- The repository's own signing settings are ignored, so a repository that asks for signing where you do not gets
  an unsigned commit, and the page says `unsigned`.
- No timer, and no git for a repository that nothing on screen is showing.

## 11. The pieces

Sizes are guesses. "Yours" marks a piece that touches `src-tauri/capabilities/`.

| # | Piece | What lands | Size | After | Yours |
| --- | --- | --- | --- | --- | --- |
| 1 | the engine, reading | `git.rs`: the three ways, the pre-flight, the shadow, open, status, a file as committed, the last commits, the watch; the memory twin and the table of scenarios; the hostile probe as a test; History's reads moved onto it | M to L | F32 | yes |
| 2 | the engine, the commit | commit (a path as on disk, as staged, or as given bytes), take back, start a branch; signing as ruled; the probe's commit, sign and stale-branch parts as tests | M to L | 1 | yes |
| 3 | the panel, reading | the proposal, the rail button and Alt+0, head, rows and their words, every line of section 6, open, Compare, the last commit, the spine mark; the docs | M | 1 | |
| 4 | ticks and Commit | three-state ticks, the field, the line under it, the badge, Commit, the unsaved question, take back, the notices | M | 2, 3 | |
| 5 | the commit page | `marxy:commit`: the bar, what is not run, the message with a body, the patch, Copy the patch | M | 4 | |
| 6 | restore as committed | `x`, with the round-trip check; a gone file brought back as a new document | S | 3 | |
| 7 | this branch since main | one more read in `git.rs`, what a branch changed since it left its base; a page of it, each file to Compare, recent commits in the panel, notes gathered by the Reply page | M | 3 | yes |
| 8 | part of a file | a tick on each change on the commit page; the part state made by Marxy | M | 5 | |
| 9 | start a branch here | from the head's menu; lifts "on no branch" | S | 4 | |
| 10 | the other worktrees | rows in the head's menu, each opened as a place | S | 3 | |
| 11 | a registry for the head's chips | a structure change, alone | S | | |
| 12 | the branch chip | the branch in a document's head, pressed to show the panel | S | 3, 11 | |

Pieces 1 and 2 are in Rust, 7 adds one read there, and each of the three waits for your merge; 3 can be built
against the memory twin while 2 is reviewed. After 4 the kit does its job. Rows go into the tracker when the design is ruled, with these names; R27
in the tracker is the ruling.

## 12. Decisions for the owner

- [ ] **1. Ticks.** Marxy's own, written to the repository at Commit (recommended); or git's index, live: Space
      runs `git add`, a terminal sees each tick, and a file edited after its tick is committed as it was when
      ticked.
- [ ] **2. Signing.** As your git does, from your own settings only (recommended); or never, with `unsigned`
      said before each commit; or no commit from Marxy where your git would sign, which today is everywhere.
- [ ] **3. Hooks.** Never run, and named where you commit (recommended); or no commit from Marxy in a repository
      that has a pre-commit or commit-msg hook; a way to vouch for a repository of your own and run its hooks
      would be a design of its own, later.
- [ ] **4. The badge.** Files ticked (recommended, the frame's rule); or that and a dot while the folder differs
      from the last commit, as Versions has one for unsaved; or the sketch's count of changed files.
- [ ] **5. The message.** The panel's field for one line and the commit page for more (recommended); or the page
      only, with the panel for ticking.
- [ ] **6. After piece 4.** The commit page, then restore (recommended: it finishes committing); or this branch
      since main first, to read an agent's work in Marxy sooner.
- [ ] **7. Alt+0** for the rail's tenth button (recommended); or no chord past the ninth.

## 13. What this report did not do

- No code changed. Sizes are guesses.
- Everything was run on Windows with git 2.52. The probe is a bash script written for macOS and Linux too, and
  was not run there.
- Your own key was never touched. Signing was tried with an SSH key made for the test; OpenPGP, X.509, a key held
  by an agent and a key with a passphrase were not tried.
- That an include, or a `.git` file, can make git reach a server is inferred from what git does with a path,
  not tried.
- Starting a branch, and a commit that holds part of a file, were not run end to end; their commands ran one by
  one in the hostile table.
- A repository's first commit, a commit on no branch and concluding a merge are left out, not probed.
- No repository of a million files was timed. Your own ignore file through the shadow was tried on a test
  repository, not on yours.
- The glance for the panel's rows is not designed: rows open as rows do everywhere, so the `glance` proposal
  applies as it does to any list.
- The prototype is a drawing in HTML, not Marxy's code. Its window is laid out to Marxy's numbers and wears the
  Ink theme's colours; its repository is made up and its fonts are the system's.

## The prototype

`prototype.html`: a drawn Marxy window with a column of controls beside it. Click the window once and the keys
below work in it.

| Try | What it shows |
| --- | --- |
| `j` `k`, then Space on a few rows | ticks, the part state on `sources.md`, the badge, the line under the field |
| `~` on a row | the Compare page in the Side |
| `/`, a message, Enter | the commit: the six steps under *What git was asked*, the ledger of what was written, the notice |
| `u` on the last commit | the commit taken back: rows and message return |
| *Commit…* in the head | the commit page: what is not run, the message, the patch |
| `x` on a row | restored as committed: an unsaved change, nothing written |
| Space on `harbour.psd` | a file behind a filter: no tick, and why |
| the states | a merge under way, no repository, another account's, an include, on no branch |
| the decisions | each of decisions 1 to 4 both ways, in the window and in the ledger |

`node work/reports/2026-12-12-git-kit/check.mjs` clicks through all of it in headless Edge and checks what the
window then says: 70 checks, among them that the page asks nothing of the network and logs no error.
`--pictures` rewrites the four pictures.
