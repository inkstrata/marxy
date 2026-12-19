# The verbs that change files: rename, move, trash, delete

Written 2026-12-18 on Osiris, from `main` at `801e18c7`. A design, not a change: nothing in `apps/`, `packages/` or
`docs/` moves in this pull request. `PROMPT.md` beside this file is the request. `prototype.html` is the idea to try:
open it in any browser, nothing to build. It is a drawing of Marxy's window in the Indigo look with the columns page in
front, where this report's keys, menu rows, questions and Undo work on a pretend disk. `check.mjs` presses through it in
headless Edge, and the pictures here are of it. Two files of notes stand under the report: `survey-code.md` (what the
code has today, by file and line) and `survey-os.md` (what each system's trash, rename, copy and delete calls do, each
fact marked as read from its source or not).

## Bottom line

- **Seven verbs:** Rename, New folder, New file here, Duplicate, Move to…, Move to trash, Delete for good. Today Marxy
  has none: the shell can write a file's contents and nothing else (section 1).
- **Rigor is ten rules** (section 2), each a thing a test can prove. The first: nothing is lost by surprise. A verb
  can be taken back, or it says before it acts that it cannot, and asks.
- **Trash first, and the trash is the system's.** Delete on a row moves it to the Recycle Bin or the Trash, with a
  notice and *Undo*. Where a disk has no trash (most shares, many memory sticks) Marxy says so before it acts, and
  never deletes in the trash's place.
- **Delete for good is its own verb:** its own chord, asked every time, never remembered. The question names what
  goes, counted first, and the shell removes only what it counted.
- **Nothing is ever replaced.** A taken name is refused, or numbered for a copy. There is no *Replace?* to answer
  wrongly.
- **Unsaved text is never touched.** The tab of a renamed or moved file follows it. A trashed file's unsaved changes
  stay in their tab, and the notice says so.
- **What Marxy knows about a file follows it:** its tab, reading place, notes, pins, reading choices, trust and
  earlier copies. Today only the tab, the notes and the encoding chosen follow (section 6).
- **One door.** One module in the shell judges and makes every change (`change/`), behind two new needs in the scope;
  one owner in the page (`files/change.ts`) runs the verbs, the questions and Undo. A check fails on a rename or a
  remove written anywhere else.
- **A spike, then seven pieces** (section 8), none above M. Four hold Rust and a new command, so the owner merges
  them. No new dependency.
- **Nine decisions** in section 9, each with a recommended answer. No build row is written until they are ruled.

## 1. Today

- **The shell writes contents, nothing else.** Its two writes are `write_file_atomic` and `write_file_new`
  (`src-tauri/src/main.rs:192-239`). No rename, move, copy, new folder, trash or remove exists for the reader's files:
  the only renames and removes in the shell are the save's own staging and Marxy's caches (`survey-code.md`, section 1).
- **The explorer may not write at all.** A folder the reader goes into is *browsed*: listed, its entries' facts read,
  a file read on rest, "and never a write" (`docs/desktop-shell.md:303`). Writing is allowed to a file the reader
  opened, a folder they picked in the picker and Marxy's own folders (`scope.rs:75-78`).
- **The verbs have nowhere to sit yet.** The one file menu is ruled and being built (R32, F89); its Change group is
  left to this pass (`../2026-12-17-context-menu/`, section 5). Places' rows have reading verbs only
  (`left/panels/places.ts:285-322`); the columns' rows have none.
- **The columns list a folder once.** Nothing watches it or lists it again (`explorer/page.ts:356`), so a change on
  disk, by anyone, is not shown until the reader leaves the folder and comes back.
- **One row at a time.** A column has one cursor and no ticks (`explorer/page.ts:803`), as ruled on 10 December.
  Places has ticks (Space).
- **Marxy asks in two ways,** and neither is shared: the unsaved question, a notice that stays and takes focus
  (`close.ts:371-425`), and Privacy's question drawn in place of its button (`settings/settings.ts:628-670`).
- **A file removed by another program** leaves its tab open with "The file was removed from disk … your open copy is
  unchanged" (`notices/disk.ts:13`), withdrawn if the file comes back.
- **A file renamed by another program** is followed by its open tab, and through the store by its notes and the
  encoding chosen for it (`document/live-reload.ts:343-368`, `notes/store.ts:146-156`,
  `document/encoding.ts:208-240`). Its reading place, its line in Recent, its pin, the kind chosen, trust and earlier
  copies stay under the old name (section 6).

What is already there to build on:

| Need | Already in the shell |
| --- | --- |
| a rename that never replaces | `renameat2` and `renamex_np` with the no-replace flag, a link-then-unlink fallback, `MoveFileExW` without replace (`atomic_write.rs:711`, `863-896`, `918-934`) |
| the folder cannot be swapped under a write | `hold_parent` holds the folder open through the write; on Windows it cannot be renamed or turned into a junction meanwhile (`scope.rs:626-662`) |
| a file changed since it was seen | the save's own check, error `changed` (`atomic_write.rs`, `error.rs`) |
| a link is described, not followed | `link_of` (`commands/browse.rs:161`) |
| a file kept online is known | Windows' offline and recall marks, macOS's dataless mark (`commands/browse.rs:101-137`); Linux has none |
| a disk's kind | local, removable, network, disc (`commands/computer.rs`) |
| a notice with buttons | `notify` with `actions` (`notices/index.ts:353`) |

What each system gives (`survey-os.md`):

| | Windows | macOS | Linux |
| --- | --- | --- | --- |
| The trash | the shell's `RecycleItem`: recycles or fails, never deletes | `NSFileManager`'s `trashItem`, which answers with where the item went (not read from Apple's page) | nothing in the system: each program writes the FreeDesktop Trash layout itself |
| A disk with no trash | the call fails: "Recycle Bin is not available on this drive" | the call fails (not read from Apple's page) | a per-disk trash is made on demand; where it cannot be, the spec says refuse, and never erase without asking |
| Rename without replacing | `MoveFileExW` without the replace flag | `renamex_np` with `RENAME_EXCL` | `renameat2` with `RENAME_NOREPLACE`; `EINVAL` where the filesystem lacks it |
| The standard library | `fs::rename` and `fs::copy` replace without a word on every system; no stable call refuses | | |

Two things in that table decide much of what follows. The standard library's rename **replaces silently**, so no verb
here may use it. And a trash that cannot take a file **fails** on every system when called the right way, so "no
trash" can be a stop and never a quiet delete.

## 2. What rigor means

The owner's ruling was "allowed to delete. treated with rigor." These ten rules are what this pass takes rigor to mean.
Each is written so a test can prove it; the test is named under it.

1. **Nothing is lost by surprise.** Every verb can be taken back, or says before it acts that it cannot, and asks.
   Rename, New folder, Duplicate, Move and Move to trash have Undo. Delete for good has none, so it asks.
   *Proved by:* each verb's test ends with Undo and compares the folder with the folder before it, name by name and
   byte by byte; Delete for good's test fails if anything is removed before the question is answered.
2. **Nothing is replaced.** No verb writes over a name that is there. Rename, Move, New folder and putting a file back
   are refused when the name is taken; a copy takes the next free name. The shell's rename is the one that refuses,
   never `fs::rename`. *Proved by:* each verb run at a taken name (a file, a folder and a link there in turn): the
   error is `exists` and both things are as they were. On a disk that folds case, `Notes.md` to `notes.md` is a rename
   of one file, not a collision.
3. **Trash first, and the trash never turns into a delete.** The trash is the system's own, so the system's own way
   back works too. Where a disk has none, the row reads *Delete for good…* instead of *Move to trash*, and if the
   system refuses at the act, nothing is removed. Marxy never copies a file to another disk to trash it and never
   falls back to removing it. *Proved by:* on a disk with no trash the trash call returns its refusal and the file is
   there; no code path leads from that refusal to a remove.
4. **Delete for good is asked every time, by name and by number.** No "do not ask again", no setting that turns the
   question off. Cancel is the default button. The count comes first: files, folders and bytes, links counted and
   never followed. The act removes only what was counted: something that appeared since is left, and said.
   Marxy removes a reader's file for good by no other road. An Undo that would need a remove (a copy Marxy made, on
   a disk with no trash) leaves the copy and says so. What Marxy removes without asking is only its own: the hidden
   staging file of a copy that failed or was cancelled, and an empty folder it made, when Undo takes it back (the
   system's call removes a folder only if it is empty).
   *Proved by:* the question's numbers match the tree; a file added between the question and the answer is still
   there after, with its folder; a tree too large to count whole is refused, not estimated; no code path but the
   question's answer reaches the remove.
5. **A link is a link.** Every verb acts on the entry itself, never on where it leads. A count or a delete never goes
   down through a link or a junction, and never crosses onto another disk mounted inside the folder. *Proved by:* a
   folder holding a link to a second folder outside it is deleted for good; the second folder is untouched (a symlink
   and, on Windows, a junction).
6. **Some things are not Marxy's to change.** A disk's root, the home folder and what is above it, the system's own
   folders, the folders the system gives the reader (Documents, Downloads and the rest, themselves, not what is in
   them), Marxy's own folders, and a file kept online. Refused in the shell with the reason, whatever the page asks
   (section 4). *Proved by:* a test per line of the list, through the shell.
7. **Unsaved text is never touched,** and no verb waits on a save. A renamed or moved file's document follows it with
   its unsaved changes still unsaved. A trashed or deleted file's unsaved changes stay in their tab, as they do today
   when another program removes it. *Proved by:* type, do not save, run each verb on the file: the text is in the
   tab, and Save or Save as still works.
8. **What the reader saw is what is changed.** Each act carries what the row showed (its size and time), and the
   shell checks the entry is still that one before it acts: error `changed` if not, and the folder is listed again.
   The folder is held open through the act, as a save holds it. *Proved by:* replace the file behind a listed row,
   press Delete: nothing is trashed, the column lists again.
9. **Said, and recorded.** Every change ends in a notice that names what happened and offers Undo where there is one.
   Every change, refused ones too, is a line in a record the reader can read and clear (section 5). *Proved by:* each
   verb's test reads the notice and the record's last line.
10. **One door.** One module in the shell makes every change; one owner in the page runs them. Nothing else in the
    code renames, removes or copies a reader's file, and a check holds that (section 7).

## 3. The verbs

![The columns page with the file menu open on notes.md: after the reading groups, the Change group reads Pin, Rename F2, Duplicate, Move to…, Move to trash Delete](menu.png)

All seven are rows of the file menu's Change group (R32, section 5), so they are wherever a file is shown. Each is also
a command, so the Line runs it and Keys can bind it.

| Verb | Row | Key on a row | Asks first | Undo |
| --- | --- | --- | --- | --- |
| Rename | *Rename* | F2 | no | renames back |
| New folder | *New folder* (a folder's menu, a column's own menu) | Mod+Shift+N | no | removes it while it is empty |
| New file here | *New file here* (a folder's Do group, as R32 drew it) | | no | nothing is written until Save |
| Duplicate | *Duplicate* | | no | the copy goes to the trash |
| Move | *Move to…* | | no | moves back |
| Move to trash | *Move to trash* | Delete; on macOS Cmd+Backspace, as in Finder | a folder: yes. A file: no (decision V2) | puts it back |
| Delete for good | *Delete for good…*, a row only where the disk has no trash (decision V3) | Shift+Delete; on macOS Cmd+Alt+Backspace | always | none, and the question says so |

Four rules hold for all of them:

- **A key acts on a row, never on the page.** The keys work on the cursor row of a focused list of files: the
  columns, the table, Places. With a document in front they do nothing. From a tab, a crumb, the page's head or the
  file card the verbs are reached through the menu, which takes two steps and names the file in its head.
- **One thing at a time,** in this pass. A folder is one thing. With rows ticked in Places the Change group is left
  out; many at once is a later piece.
- **The row is left out when the verb cannot run** (R32's M5). When none of the seven can run, one note row says
  why, under what is left of the group: "One of the system's folders. Marxy does not change it." *Pin* stays, since
  it changes nothing on disk, and so does *New folder* on a folder whose contents may change (Documents).
- **The Backspace chords are the Mac's only.** Ctrl+Backspace is how a word is deleted in a field on Windows and
  Linux, and a slip of the focus must not turn that into a file in the trash.

### Rename

![Renaming notes.md in place on its row: the stem selected, and under the field "plan.md is already here"](rename.png)

F2 turns the row's name into a field, in place, with the stem selected and the extension left out of the selection,
so a slip does not change how the file is read. Enter renames. Esc, or a click away, leaves the name as it was: a
click elsewhere is not a decision to write. One line under the field says why a name will not do, as it is typed:

| The name | The line |
| --- | --- |
| is taken | "`plan.md` is already here." |
| is empty, or `.` or `..` | "A name is needed." |
| holds a character the system refuses | "A name cannot hold `:` here." |
| is one the system keeps (Windows: `CON`, `NUL`, `COM1`…, with any extension) | "Windows keeps the name `NUL`." |
| ends in a dot or a space (Windows) | "A name cannot end in a dot or a space here." |
| is too long | "That name is too long: 255 at most." |

The line is a hint from what the page holds. The shell judges the name again and is the one that refuses
(`invalid`, `exists`). A name that differs only in case is a rename of the same file. A name that starts with a dot is
allowed and the line says "A name that starts with a dot is hidden."

Elsewhere than a row (a tab, a crumb, the file card), *Rename* opens a second menu in the first one's place, as R32's
M6 has it, holding the same field and line. It is the one new surface this pass asks for, and the prototype does not
draw it.

After: the cursor is on the new name, the notice reads "Renamed to `plan.md`" with *Undo*, and everything Marxy
knows about the file has followed it (section 6). A folder renames the same way; every open file under it follows.

### New folder, New file here

*New folder* puts a field row into the column, where the name will sort, reading "New folder" and selected. From a
folder's menu it is made inside that folder, whose column opens to show the field; from a column's own menu (its
empty space) and by the chord, in the column the cursor is in. Nothing is on disk until Enter; Esc leaves nothing.
The same line as Rename's says why a name will not do. Undo removes the folder while it is still empty ("Removed the
empty folder `drafts`"); once anything is in it, Undo says "`drafts` is no longer empty. It was left."

*New file here* writes nothing. It opens a new scratch document, as Mod+N does today, whose Save as starts in this
folder. "Nothing is written until Save" stays true (`docs/using-marxy.md`), and no new call is needed: the save
dialog already takes a starting path (`shell/tauri.ts:709`).

### Duplicate

A file only, in this pass. The copy lands beside the original as `notes copy.md`, then `notes copy 2.md`: the same
words on every system. It is written whole under a hidden name in the same folder, flushed to disk, and only then
given its name by the rename that refuses, so a half-written copy is never seen under a real name and a failure
leaves nothing behind. The copy keeps the original's bytes, its permissions and its modified time; what else it
keeps (extended attributes, Windows' alternate streams and with them the mark of a download) differs by system and
is on the spike's list.

A large file shows its progress in a notice with *Cancel* ("Copying `film.mkv`: 1.2 of 3.4 GB"); cancelled, it
reads "Copying `film.mkv` was cancelled. Nothing was left." Room is checked first: "Not enough room on `D:`: 3.4 GB
needed, 1.1 GB free." Undo moves the copy to the trash, and only if it is still the file Marxy made ("`notes copy.md`
has changed since. It was left."). On a disk with no trash the copy is left: "`E:` has no Recycle Bin.
`slides copy.pdf` was left", with *Delete the copy for good…*, which asks. A link is not duplicated (the row is left
out); a folder's Duplicate is a later piece.

### Move to…

![The file menu's second menu, ‹ Move to: the places, the folder in the other pane, two recent folders, Another folder…](move.png)

*Move to…* opens a second menu in place: the reader's places, the folder in the other pane when it shows columns,
the folders moved to earlier in this session, then *Another folder…*, which opens the system's folder picker.

- **On the same disk** a move is one rename that refuses a taken name: "`notes.md` is already in `archive`." Nothing
  is offered in its place (decision V7).
- **Across disks** a move cannot be one step. Marxy copies as Duplicate does, reads the copy back to compare it with
  the original, and only then moves the original to its own disk's trash, so the move can still be undone (decision
  V6). If that disk has no trash the original stays and the notice says so: "Copied to `archive` on `D:`. The
  original is still on `E:`, which has no trash", with *Delete the original for good…*, which asks.
- **Undo across disks** puts the original back from its trash and sends the copy to its own disk's trash. Where the
  copy's disk has none, the copy is left: "Moved back to `work`. The copy is still on `E:`, which has no trash",
  with *Delete the copy for good…*, which asks. An undo never removes a file for good (rule 4).
- **A folder across disks** is refused in this pass: "Marxy moves a folder within one disk only", with *Reveal*.
- **Into itself** is refused: "Marxy cannot move `drafts` into itself."
- **An open file** follows, as with Rename.

### Move to trash

![After Delete on notes.md: the row is gone, the cursor on the next row, and the notice reads "notes.md is in the Recycle Bin" with Undo](trash.png)

Delete on a row. A file goes at once, with no question: the notice reads "`notes.md` is in the Recycle Bin" (the
Trash, on macOS and Linux) with *Undo*, and the cursor moves to the next row. A folder asks first, because a folder
is many things at once and the reader cannot see them from its row:

> **Move `drafts` to the Recycle Bin?**
> 214 files and 12 folders, 48.3 MB.
> [ Cancel ]  [ Move to the Recycle Bin ]

The reasoning for not asking about one file: a question on every Delete teaches the hand to press Enter without
reading, and that habit is what makes the one question that matters (Delete for good's) worthless. So Marxy asks only
when the answer is worth reading: many things at once, or no way back. Decision V2 has the other choices.

What the trash is:

- **The system's own, called so it fails rather than deletes.** On Windows the shell's recycle call; on macOS
  `NSFileManager`'s; on Linux the FreeDesktop layout, written by Marxy as every Linux file manager writes it, so
  Files and Dolphin show and restore what Marxy trashed. No new dependency: the `trash` crate is unmaintained since
  its "final planned release", does not say where an item went, and on Linux copies across disks when a rename
  fails, which rule 3 forbids (`survey-os.md`, section 1).
- **Never emptied by Marxy.** Marxy puts things in and takes its own back out. Emptying is the system's.
- **A disk with no trash** is known from the listing where the system can say so beforehand, and then the row reads
  *Delete for good…*. Where it cannot be known beforehand, the row reads *Move to trash*, the system refuses, nothing
  is removed, and the notice says "`E:` has no Recycle Bin. `notes.md` was not moved", with *Delete for good…*.

An open tab: a clean tab on the file closes with it, and Undo opens it again in its place. A tab with unsaved
changes stays, marked removed as today, and the notice adds "Its unsaved changes are still in its tab" (decision V5).

### Delete for good

![The question before a folder is deleted for good: its name, 214 files and 12 folders, 48.3 MB, that none of it can be brought back, what is open in Marxy, Cancel as the default button](delete.png)

Shift+Delete opens the question; it never deletes by itself. The row is in the menu only where the disk has no
trash; otherwise the verb is reached by its chord or from the Line, so the destructive row never sits one row under
the safe one (decision V3).

> **Delete `drafts` for good?**
> 214 files and 12 folders, 48.3 MB, in `D:\work`. None of it goes to the Recycle Bin or can be brought back.
> 2 of its files are open in Marxy. 1 has unsaved changes, which stay in its tab.
> Marxy holds 6 earlier copies and 3 notes for these files. [ ] Remove these too
> [ Cancel ]  [ Delete 214 files for good ]

- **Counted first.** The shell walks the tree without following a link and answers with the numbers and a ticket.
  The walk is bounded (100,000 entries): a larger tree is refused for this verb, "Too many files for Marxy to count:
  more than 100,000", with *Reveal*, because an estimate is not a count.
- **Only what was counted goes.** The delete takes the ticket, walks again and removes an entry only if the count
  saw it. Something new is left in place with its folders, and the notice says "3 files appeared after you were
  asked. They were left."
- **A failure part of the way is said exactly:** "Deleted 198 of 214 files. 16 are still in `drafts`: in use by
  another program." What is left is where it was.
- **Never across a disk's edge, never through a link.** A link is removed as a link. A disk mounted inside the
  folder stops the count: "Another disk is mounted at `drafts/backup`."
- **Cancel is the default.** It has the focus when the question opens, so Enter cancels, as Esc does. The other
  button names the act and the number, and acts on a click, or on a key pressed once the focus has been moved to it.
- **A single file is asked the same way:** "Delete `notes.md` for good? 1 file, 4.2 KB, in `D:\work`. None of it
  goes to the Recycle Bin or can be brought back." On a disk with no trash the second sentence reads "None of it can
  be brought back."
- **What Marxy itself still holds is named:** notes and earlier copies are the reader's own, so they stay unless the
  box is ticked. The file's reading place, reading choices, trust and its line in Recent go with it, so a new file
  of that name starts clean.
- **Never remembered.** No "do not ask again", no setting.

### Undo

Each change that can be taken back is put on a list kept for the session, newest first. *Undo* on the notice takes
the newest back; so does Mod+Z while the columns, the table or Places has the focus (a document's Mod+Z stays the
text's), and "Undo: move `notes.md` to the trash" in the Line. An undo hands the shell back the receipt of the change
(section 7), so it is judged by what the shell itself did and not by a path the page sends. It is checked like any
change: it never replaces ("`notes.md` cannot be put back: that name is taken now"), it needs the folder to be there
still ("`notes.md` cannot be put back: its folder is gone"), and it acts only if the thing is still the one Marxy left
("`notes copy.md` has changed since. It was left."). A refused undo stays on the list, so it can be tried again. With
nothing on the list: "Nothing to undo." The list does not outlive the window. After a restart the record still says
where each thing went, and the system's own trash can put it back.

## 4. Where, and what is refused

### Where Marxy may change files

Today a browsed folder gives no write at all. This pass proposes two new needs beside the scope's six
(`scope.rs:44-64`), judged as the others are: by spelling, then by the canonical path, then by the held folder.

| Need | Admits | Asked by |
| --- | --- | --- |
| **Change** | an entry directly in a folder the reader browsed, an entry under one of their places or a folder they picked, or a file they opened. The entry is judged as itself, never where a link at it leads | rename, move (its source), trash, delete |
| **Make** | a new name directly in a browsed folder, or under a place or a picked folder | new folder, duplicate, move (its destination) |

Three things follow from the two rows. A rename needs Change alone: the new name is a name, never a path, so it lands
in the folder the entry is in. A file the reader opened from a folder they never browsed can be renamed, moved out,
trashed or deleted from its tab, but not duplicated there: Marxy was given the file, not the folder, so *Duplicate*
is left out. And the reader's grant on an opened file follows it through a rename or a move, as its tab does. Putting
a thing back asks neither need: it is judged by its receipt (section 7).

A browsed folder stays flat: its own entries, nothing one folder down. It still gives no `Write`, so no file's
contents are written because the reader looked at a folder. This changes one sentence of the shell's account of why
browsing is safe ("and never a write"), which is why it is decision V1. The measure that account uses still holds:
only a gesture of the reader's marks a folder browsed, and a document cannot make the page change a file, because
the verbs are commands run from a row or a menu and nothing in a document reaches them.

### What is refused, by the shell, with its reason

| What | Why, as the reader is told | Verbs refused |
| --- | --- | --- |
| a disk's root, a share's root | "`D:\` is a disk. Marxy does not change it." | all |
| the home folder, and each folder above it | "Your home folder. Marxy does not change it." | all |
| the system's own folders and all in them (Windows: the Windows folder, Program Files, ProgramData; macOS: `/System`, `/Library`, `/usr`, `/bin`, `/sbin`, `/private`; Linux: `/usr`, `/etc`, `/bin`, `/sbin`, `/lib`, `/boot`, `/var`, `/proc`, `/sys`, `/dev`, `/run`) | "One of the system's folders. Marxy does not change it." | all |
| a folder the system gives the reader, itself: Desktop, Documents, Downloads, Pictures, Music, Videos, asked of the system and not matched by name | "`Documents` is one of your system folders. Marxy changes what is in it, not the folder." | all on the folder; none on what is in it |
| Marxy's own data and config folders and all in them | "Marxy keeps its own files here. Settings › Privacy clears them." | all |
| a file with the system's mark (Windows' system attribute) | "A system file. Marxy does not change it." | all |
| a place's root, or a folder that holds one | "`notes` is one of your places. Take it off Places first." | trash, delete (a rename or a move is followed) |
| a file kept online and not on this disk; a folder holding one | "Kept online, not on this disk. Marxy cannot say where it would go." | all, until the spike shows which are safe |
| an entry inside an archive | the group is left out | all (*Extract…* is a later piece) |
| a file marked read-only or locked | "`notes.md` is locked. Unlock it in Finder first." Marxy never clears a mark to make a verb work | as the system refuses |
| a file in use by another program | "`notes.md` is in use by another program", with *Try again* | as the system refuses |
| no permission | "You do not have permission to change `notes.md`." Marxy never asks for more rights | as the system refuses |
| Lockdown on (F72) | "Lockdown is on. Marxy changes no files." | all, in the shell |

The list is short on purpose. The systems' own permissions already stop most of it for an ordinary account; this is
the second fence, for the folders a slip would hurt most. Decision V8 is the owner's look at it.

**How the shell knows a folder holds a file kept online,** without walking every folder before every verb. Trash and
Delete for good count a folder first, and the count reports files kept online. For a rename or a move, the proposal
is that the shell counts first only where the folder itself carries a sync program's mark (it sits in a tree such a
program keeps), with the same bound as Delete for good's count; a folder with no such mark is renamed or moved in one
call, unwalked. Whether a folder carries a mark the shell can read on each system, and whether a rename in place is
safe even when a file inside is kept online (nothing fetched, the sync program told of a rename), is question 10 of
the spike. If it is safe, the rename's line comes off this list.

## 5. Questions, notices and the record

**Questions** are decision notices, the kind the unsaved question already is: they stay until answered, take the
focus, and Esc is Cancel. No new dialog is drawn (decision V4 has the system's own dialog as the other choice).

**Notices,** by the writing rule of 18 December: what happened first, in the reader's words, ending on what the
reader can do.

| When | The notice | Its button |
| --- | --- | --- |
| renamed | "Renamed to `plan.md`" | Undo |
| folder made | "New folder: `drafts`" | Undo |
| duplicated | "Duplicated as `notes copy.md`" | Undo |
| moved | "Moved to `archive`" | Undo |
| moved across disks | "Moved to `archive` on `D:`. The original is in the Recycle Bin." | Undo |
| trashed | "`notes.md` is in the Recycle Bin" | Undo |
| trashed, with unsaved changes | "`notes.md` is in the Recycle Bin. Its unsaved changes are still in its tab." | Undo |
| deleted for good | "Deleted `notes.md` for good" | none |
| copy cancelled | "Copying `film.mkv` was cancelled. Nothing was left." | none |
| undone | "Put back `notes.md`" · "Renamed back to `notes.md`" · "Moved back to `work`" · "Removed the empty folder `drafts`" · "`notes copy.md` is in the Recycle Bin" | none |
| undone, the copy left | "Moved back to `work`. The copy is still on `E:`, which has no trash" | *Delete the copy for good…* |
| an undo refused | "`notes.md` cannot be put back: that name is taken now" · "`drafts` is no longer empty. It was left." · "`notes copy.md` has changed since. It was left." | none |
| something appeared while Marxy asked | "Deleted `drafts` for good. 1 file appeared after you were asked. It was left." | none |
| the folder changed | "This folder changed on disk. It was listed again; nothing was done." | none |
| refused | the reason from section 4, as a refusal | *Reveal*, where the system's file manager can do it |

The trash is named as the system names it where the reader has to find it (the Recycle Bin; the Trash). The row's
verb is the same everywhere: *Move to trash*.

**The record.** Each change, done, undone or refused, is one line in a file in the data folder: the time, the verb,
the path, where it went, how it ended. Five hundred lines, oldest dropped. It holds paths, as `history.json` does, so
Settings › Privacy lists it with its size and clears it, and a page lists it for reading: *What Marxy changed*. It is
a record, not a second undo: after a restart it tells the reader where a thing went.

## 6. What follows a file

Marxy keys what it knows about a file by its path. A rename or a move that leaves that behind is a quiet loss, so one
owner (`files/moved.ts`) carries all of it, and the same owner handles a rename another program made, which today
carries the tab, the notes and the encoding choice only (`survey-code.md`, section 6).

| What Marxy holds | Where | Renamed or moved | In the trash | Deleted for good |
| --- | --- | --- | --- | --- |
| the open tab, its history steps | `layout.json` | follows (`window-tabs.ts:181`) | a clean tab closes; one with unsaved changes stays | the same |
| the open document | memory | follows, unsaved changes still unsaved (`store.rename`) | stays if unsaved | the same |
| notes | `notes.json` | follow (today, through the store) | stay | stay unless the box is ticked |
| reading place | `positions.json` | follows (today: left behind) | stays | dropped |
| recent files, pins | `history.json` | follow (today: left behind) | stay | dropped |
| the encoding chosen | `readings.json` | follows (today, with the store: `document/encoding.ts`, `moveHeld`) | stays | dropped |
| the kind chosen, Source chosen for code | `kinds.json`, `readings.json` | follow (today: the kind is left behind; the Source choice was not checked) | stay | dropped |
| trust: raw HTML, remote images, Run | `trust.json` | follows (today: left behind) | stays | dropped |
| earlier copies | `versions-<key>` | follow: the key is made from the path, so the copies are filed again (today: left behind) | stay | stay unless the box is ticked |
| a place | config | its root follows | refused | refused |
| the search index | memory | told at once, not left to the watch | told | told |
| the columns | the page | both folders listed again, the cursor on the new name | listed again, the cursor on the next row | the same |

A folder moves every path under it, in each of these, bounded by the caps those files already have.

Putting a file back (Undo, or the system's own restore seen by the watch) finds everything where it was, because
the trash moves nothing in this table.

## 7. One owner

**In the shell: `src-tauri/src/change/`,** with its commands in `commands/change.rs`. Nothing else renames, removes
or copies a reader's file.

| Command | Does | Needs |
| --- | --- | --- |
| `change_rename` | a new name in the same folder; refuses a taken one | Change |
| `change_make_folder` | a new, empty folder | Make |
| `change_copy` | a copy under a new name, staged then named; reports bytes done, can be cancelled | Read, Make |
| `change_move` | the same disk: one rename that refuses. Across disks: copy, compare, then the original to its trash | Change, Make |
| `change_trash` | the system's trash | Change |
| `change_restore` | takes back what a receipt records: a rename, a move, an item in the trash, a copy or an empty folder Marxy made. Refuses a taken name, and acts only if the thing is still the one Marxy left | its receipt |
| `change_count` | a folder's files, folders, bytes, links, files kept online; answers with a ticket | Change |
| `change_delete` | removes what a ticket counted, nothing else; answers with what went and what was left | Change |

- **Every change answers with a receipt,** which the shell keeps for the session: what was done, where the thing
  was, where it went, and its size and time as Marxy left it. Undo hands the receipt back. So an undo cannot be
  pointed at a path of the page's choosing, and it still works when the scope no longer admits the folder: a file
  opened from a folder the reader never browsed and trashed from its tab can be put back. A receipt is not a
  ticket: a ticket is a count, and only Delete for good takes one.
- **Every command judges for itself:** the scope's need, the refusals of section 4, the name, and that the entry is
  still the one the page saw. The page's own checks are for drawing; the shell's are the rule.
- **The folder is held through the act,** as a save holds it. On Windows a rename and a delete are made on the
  entry's own handle, opened without following a link, not on its name. On Unix they are made by name inside the
  held folder. The trash calls take a path on every system, so there the entry is checked through a handle just
  before the call.
- **Not covered,** in the same words the shell's account uses for a save: on Unix an entry can be swapped between
  its check and the call inside the held folder; the trash is called by path on every system. Both windows are a
  few instructions wide and need another program writing in that folder at that moment.
- **The trash is three small modules** behind one shape (*is there one here*, *put*, *put back*): the shell's COM
  call on Windows through the `windows` crate Marxy already has, `NSFileManager` through `objc2-foundation`, which
  it already has, and the FreeDesktop layout in plain Rust. No new crate, so no change to the allow-lists.
- **The listing carries what the menu needs.** `browse_dir` answers, per folder, whether its disk has a trash where
  that can be known, and per entry a `guard` when section 4 refuses it, so a menu is still built from what the
  surface holds and costs what a click costs (R32, section 8).
- **The memory shell is the twin.** It gains real folders (today a folder is only a path's prefix, so an empty one
  cannot exist), a trash, the refusals, and a switch for a disk with no trash, so every rule is tested in the
  browser build too.

**In the page: `files/change.ts`** owns the verbs as commands with a file as their argument (the shape F89 gives
the reading verbs), the field, the questions, the notices, the Undo list and the record. **`files/moved.ts`** owns
what follows a path (section 6). The explorer and Places call the commands; the kit context gains no call that
changes a file.

**Checks and tests.**

- A repository check fails on `fs::rename`, `fs::remove_file`, `fs::remove_dir`, `fs::remove_dir_all` and `fs::copy`
  in the shell outside `change/`, the save (`atomic_write.rs`) and the two cache cleaners named today.
- The rules' tests run in Rust on all three systems before the first verb ships: macOS in `ci`, Windows in the
  nightly, and Linux in a job that runs `cargo test`, which is the owner's to add (`.github/` is the owner's).
- `check:tauri` gains a case per verb in the real window, on a folder of its own under a temporary path.
- Browser tests drive each verb through the memory shell, a question and an Undo each.
- `docs/desktop-shell.md` (the two needs, the browsed folder's rule, a section on changing files),
  `docs/using-marxy.md`, `docs/keys.md`, `docs/data-on-disk.md` (the record) and `docs/principles.md` (the two
  owners) change with the pieces that make them true.

## 8. What it would take

A spike first, because what the systems do in the corners is not something to read about and then trust. Sizes are
guesses: S is less than a night's piece, M a night's piece, L more.

| # | Piece | What | The reader sees | Size | After | Merged by |
| --- | --- | --- | --- | --- | --- | --- |
| 0 | `change-spike` | a small Rust program that runs the list below on Windows, macOS and Linux and writes what it found; a part per system, and a part lands alone | nothing | S a part | | the gate |
| 1 | `path-moved` | `files/moved.ts`: one owner of what follows a path; a rename another program made goes through it, so it stops leaving the reading place, pins, reading choices, trust and earlier copies behind. A repair of today's behaviour, with no verb in it | a file renamed outside keeps its place and its copies | M | | the gate |
| 2 | `change-shell` | `change/`: the two needs, the refusals, the name rules, `change_rename`, `change_make_folder`, the receipts and `change_restore` for those two; `browse_dir`'s `guard` and trash facts; the memory shell's folders; the check; the Rust tests | nothing | M | 0 | the owner |
| 3 | `change-rename` | `files/change.ts`: Rename, New folder, New file here, the field and its line, the Change group in the file menu, the notices, Undo and its list, the record; the columns list again after a change | rename and new folder | M | 1, 2, F89 | the gate |
| 4 | `change-trash` | the three trash modules as the spike settled them, `change_trash`, `change_count`, `change_restore` for the trash; Delete on a row, the folder's question, tabs and unsaved changes | Move to trash, with Undo | M | 3 | the owner |
| 5 | `change-move` | `change_copy`, `change_move`; Duplicate, *Move to…* and its second menu, across disks, progress and Cancel | Duplicate and Move | M | 4 | the owner |
| 6 | `change-delete` | `change_delete` by ticket; Shift+Delete, the question, what Marxy still holds | Delete for good | M | 4 | the owner |
| 7 | `change-record` | the record's page and its line in Settings › Privacy | *What Marxy changed* | S | 3 | the gate |

Later, each its own piece, none designed here: many at once (Places' ticks, then the columns); a folder's Duplicate
and a folder moved across disks; drag and drop; cut, copy and paste of files; *Extract…* from an archive; putting
back from the record after a restart.

### The spike's list

Each line is a question the design leans on and no source settled (`survey-os.md` marks which were read).

1. **Windows: does the recycle call fail closed** on a share, on a memory stick with no bin, and for an item larger
   than the bin allows? Which call says beforehand that a disk has no bin?
2. **Windows: where did it go, and the way back.** Does the call answer with the item in the bin? Is the shell's own
   undelete the way to put it back, and does it refuse a taken name?
3. **Windows: Explorer's own Undo.** Does an item Marxy recycled appear to Explorer's Ctrl+Z, and should it?
4. **macOS:** `trashItem` answers with the new place and fails on a disk with no Trash; an item on an external disk
   goes to that disk's own trash; whether Finder shows *Put Back* for what Marxy trashed (the `trash` crate's source
   says not always).
5. **Linux:** the layout written by hand is shown and restored by Files and by Dolphin; the per-disk trash's
   checks (sticky, not a link); what happens where none can be made (a read-only disk, a FAT stick, a Windows
   drive under WSL).
6. **The rename that refuses,** by handle or in the held folder, on NTFS, exFAT, FAT32, APFS (folding case and
   not), ext4, btrfs and a share: where the flag is refused (`EINVAL`), what the fallback does.
7. **Case and spelling.** A rename that changes only case on a disk that folds it; two spellings of one accented
   name on APFS.
8. **Links.** A symlink to a file, to a folder and to nothing, a junction, a disk mounted in a folder: renamed,
   trashed and deleted as themselves, never entered.
9. **What a copy keeps** on each system: times, permissions, extended attributes, alternate streams, the mark of a
   download, and whether the disk clones instead of copying.
10. **A file kept online.** Does a rename, or the check before one, fetch it? Where does the system's trash send it?
    For a folder that holds one: does a rename in place fetch anything, what does a move out of the synced tree do
    (fetch, fail, or leave a file that can no longer be fetched), and does the folder carry a mark of its own that
    says a sync program keeps it? This decides which verbs section 4 can let through, and where the shell must
    count before a rename or a move.
11. **Marks.** Windows' read-only and system attributes, macOS's locked flag: what each call does with them.
12. **In use.** A file open in another program, a folder with one inside: rename, trash and delete each either
    happen whole or not at all, and the error says which.
13. **Long and odd names** on Windows: a path past 260, an existing name that ends in a dot or a space.
14. **Marxy's own holds.** Its watch and its viewers (a video playing) must not make a file "in use" for its own
    verbs.

## 9. Decisions for the owner

Each has a recommended answer, first. Tick one; a comment on the pull request can overrule any of the report's
smaller choices too (the copy's name, a click away cancelling a rename, the record's length).

### R29: the verbs that change files

- [ ] **V1. Where.** Marxy may change an entry wherever the reader is looking at it: directly in a folder they went
      into in the explorer, under a place or a picked folder, or a file they opened; flat in a browsed folder, and
      never a write of contents there (recommended). This takes "never a write" out of the shell's account of a
      browsed folder. Or only under places and picked folders, with a row *Change files here…* in the explorer
      that picks the folder through the system's picker first: one more step per folder tree, and browsing stays
      read-only to the letter. Elsewhere a verb is then refused with "`archive` is not under a place or a picked
      folder. Change files here… picks it." A file the reader opened can be changed under either choice: Marxy may
      already write it.
- [ ] **V2. One file to the trash without a question,** with a notice and Undo; a folder asks, with its contents
      counted (recommended). Or every trash asks. Or none asks, a folder included.
- [ ] **V3. Delete for good lives off the menu:** its chord, the Line, and as the row only where a disk has no
      trash (recommended), so the row with no way back is never one under the row with one. Or always a row, under
      *Move to trash*. Or not built at all for now: trash only, and on a disk with no trash Marxy removes nothing.
- [ ] **V4. Marxy draws the questions,** as decision notices in the look, tested in the browser build like every
      other surface (recommended). Or the shell raises the system's own dialog for Delete for good: nothing in the
      page could answer it, which is one more fence if the page itself were ever compromised, at the price of a
      dialog out of the look that `check:tauri` cannot press.
- [ ] **V5. Unsaved changes are not asked about.** The text stays in its tab and the notice says so; a rename or a
      move carries it along (recommended). Or a verb on a file with unsaved changes asks first, as the triage of
      17 December proposed: "`chapter-1.md` has unsaved changes. The changes stay in its tab, unsaved, whatever
      you answer", with Cancel and the verb's own word (*Move anyway*).
- [ ] **V6. A move across disks** copies, compares, then moves the original to its own disk's trash, so it can be
      undone (recommended). Or it copies and leaves the original, and says so: safer still, but a move that is
      not a move.
- [ ] **V7. Never replace.** A taken name is refused and nothing is offered in its place (recommended). Or a move
      onto a taken name offers *Keep both*, which gives the one moved the next free number (`notes 2.md`). Or it
      offers *Replace*, with the file replaced sent to the trash first, and refused where that disk has no trash or
      the thing in the way is a folder. A typed name (Rename, New folder) is refused under every choice: the reader
      types another.
- [ ] **V8. The refused list** of section 4, as written (recommended). Or the owner adds to it or takes from it:
      the line most open to argument is a file kept online, which the spike may narrow to trash, delete and move.
- [ ] **V9. Order.** The spike and `path-moved` now, since neither waits on a ruling; then the shell, rename,
      trash, move, delete, the record (recommended). Or trash before rename, as the verb most asked for: it needs
      the same shell piece first either way.

## 10. What this report did not do

- **No code changed** and nothing was measured. The sizes are guesses.
- **No system call was run.** What each system does is from its documentation and from the `trash` crate's source;
  `survey-os.md` marks what was read and what was not, and Apple's pages were among those not readable. The spike
  runs them.
- **Many at once** was not designed, nor drag and drop, cut and paste of files, a folder's Duplicate, a folder
  across disks or *Extract…*. Each is named in section 8 as a later piece.
- **Whether a keymap chord can be held to one surface** (Mod+Z, Mod+Shift+N and Mod+Backspace on a list of files
  only) was not read in the keymap's code. If it cannot, those three verbs keep their rows and lose their chords
  until Keys can say it.
- **The second menu with a field** (Rename away from a row) is asked for here, is not in R32's design, and is not
  drawn in the prototype.
- **A grant that follows an opened file** through a rename or a move (section 4) was not read in the scope's code:
  how the shell learns today that a tab followed a file another program renamed is for `path-moved` to find.
- **Atlas** (R25) may lead to clearing space with these verbs. What it offers is its own pass.
- **Touch** was not designed.
- **The prototype is a drawing,** not Marxy's code: what it holds and leaves out is under *The prototype*, below.

Seen on the way, not changed:

- **The columns never list a folder again** (section 1). The week's plan of 18 December adds a row for it; piece 3
  covers Marxy's own changes, and the row covers everyone else's.
- **A rename by another program leaves most of what Marxy knows behind** (section 6). Piece 1 is that repair, and
  the plan adds its row so it can be built before the ruling.
- **Two red checks in the Windows nightly and four in the browser nightly have no row.** The same plan adds them;
  they are not this pass's.

## The prototype

Open `prototype.html` in a browser. The bench on the left sets the decisions and the disk; the window is Marxy's,
drawn, with the columns page in front and a pretend disk under it. Nothing in it touches a real file.

**The bench** has a switch for each of decisions V1 to V7, set to the recommended answer; the system (Windows, macOS,
Linux), which changes the trash's name, the file manager's, the keys and the paths; Lockdown; *Reset the disk*; two
buttons that stand in for another program (*Add a file while the question is open*, *Another program changes the
last thing changed*); "What just happened", the last notice in words; and *What Marxy changed*, the record.

| Try | What to see |
| --- | --- |
| right-click `notes.md` | the file menu with the Change group last: Pin, Rename F2, Duplicate, Move to…, Move to trash Delete |
| F2 on `notes.md`, type `plan.md` | "`plan.md` is already here." under the field; Enter refuses and nothing is replaced |
| F2, type `Notes.md`, Enter, then Ctrl+Z | a rename that changes only the case, and back |
| Delete on `notes.md`, then Ctrl+Z | the row gone, the cursor on the next row, the notice with *Undo*, its tab closed; then all of it back, the tab in its place |
| Delete on `chapter-1.md`, in `drafts` | its tab stays, marked removed, the typed line whole, and the notice says so |
| Delete on `drafts` | the question, with 214 files and 12 folders, 48.3 MB; Cancel has the focus |
| Shift+Delete on `drafts`, press *Add a file while the question is open*, then click *Delete 214 files for good* | "Deleted `drafts` for good. 1 file appeared after you were asked. It was left." |
| Delete on `notes.md` on `E:` | "`E:` has no Recycle Bin. `notes.md` was not moved", with *Delete for good…* |
| *Move to…* on `plan.md`, choose `E:\`, then Ctrl+Z | across disks: the copy made, the original in the Recycle Bin; Undo puts the original back and leaves the copy on the disk with no trash, with *Delete the copy for good…* |
| *Move to…* on `slides.pdf` on `E:`, choose `archive` | from the disk with no trash: the copy made, the original left, *Delete the original for good…* |
| Duplicate on `film.mkv` | the progress notice with *Cancel* |
| Duplicate on `notes.md`, press *Another program changes the last thing changed*, then Ctrl+Z | "`notes copy.md` has changed since. It was left." |
| right-click `Documents`, `report.docx`, `notes-place` | what is refused, as one note row under what is left of the group |
| the system switch to macOS, then Cmd+Backspace on a file (Ctrl stands in for Cmd on a keyboard without it) | the Trash, Finder, the Mac's chords and its paths |

**What it shortens.**

- **Where the verbs are.** Menus open on the columns' rows and on a column's empty space only: no *Rename* from a
  tab, a crumb or the file card, no Line, and Places' rows are not rows for the verbs.
- **One pane,** so *Move to…* has no "folder in the other pane"; *Another folder…* is a small stand-in for the
  system's picker.
- **Nothing is read or written.** A copy is a short timed stand-in, and Save and Save as are not drawn, so *New file
  here* only opens an empty tab.
- **Not built:** the bound on a count (100,000 entries), a disk mounted inside a folder, a failure part of the way
  through, a file in use, the locked, read-only and system marks, the check that a row is still the entry it showed
  (rule 8), the receipts and tickets of section 7 (the page plays the shell's part), and what follows a file beyond
  its tab (section 6).
- **A folder that holds a file kept online** is refused for every verb (`work`, because of `report.docx`): the
  report's rule before the spike. The count that would find such a file, and the mark that would call for it, are
  not drawn.

**Its checks.** `node work/reports/2026-12-18-file-verbs/check.mjs` presses through the prototype in headless Edge
(`--browser chrome` or `chromium` for another) and prints "108 of 108 checks pass": every verb with its notice, its
line in the record and its Undo, each refusal, each decision's switch, the three systems, and that nothing is asked
of the network but the page itself. With `--pictures` it also writes the five pictures in this report.
