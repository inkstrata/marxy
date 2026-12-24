# Typed text outlives the app

A design for the row R33, 24 December 2026. Nothing here is built yet. The pictures are the app of today (`main` at
`ee4c271c`) with the proposed notices, panel rows and page put into it by [`pictures.mjs`](pictures.mjs); the costs are from
[`measure.mjs`](measure.mjs).

## In short

- While a document has changes that are not saved, Marxy keeps **the changes** in a small file of its own in the data
  folder. A second after you stop typing, and every five seconds while you do not stop. Never the document, and never on a key.
- When you save, or say "without saving", that file is emptied. In an ordinary day nothing is left.
- When Marxy died instead, the next start **says so and offers the changes back**: *Put them back* or *Throw them away*. Put back,
  they are unsaved changes again, one step that Undo takes out. The file on disk is written only by your Save.
- If the file is no longer what you typed on, nothing is put into it. What you typed opens beside it as a page of its own.
- `keep_unsaved = false` turns it off. Settings › Privacy lists what is kept and throws it all away.

What a reader notices: *I typed for ten minutes, the battery died, and Marxy gave it back.*

![The offer, on the file it is about](offer.png)

## What is true today

Checked in the code, because the row's words are wider than the facts in one place.

| Where typed text is | Does the store have it | Where |
| --- | --- | --- |
| Verbs, operations, transforms, a restored copy | yes, as splices | `document/store.ts`, `apply` |
| Typed in Source | no, until Source is left, saved or closed | `source/editor-cm6.ts`; the view answers `sourceHasUnfoldedEdits` |
| Typed in a block opened in place | no, until the block is left | `commands/block-edit.ts` |
| Files a replace changed that no pane shows | yes, in stores held outside the panes | `left/held.ts` |
| A scratch document | yes, and there is no file at all | `document/scratch.ts` |

**"In every open tab" is not so.** Leaving a changed document asks first, and only clean stores are kept warm (`close.ts`,
`document/registry.ts`), so a tab the reader left holds nothing unsaved. The one exception is a file that a replace changed
without showing it: it has a tab marked unsaved and a held store. Unsaved text is therefore in at most two panes and in the held
stores, a scratch document being one of the first. The build follows those and needs nothing for tabs.

What is there to use:

- **The shell's writes.** `writeFileAtomic` with `expected` refuses when the file is not what the caller thinks it is;
  `writeFileNew` makes a file only where there is none. Both flush before they rename, so a file is whole or it is not there.
- **There is no delete**, and Versions shows how to do without one: a file no longer wanted is overwritten with nothing.
- **`files/moved.ts`** tells each holder of a path about a rename.
- **Versions** keeps what was *on disk*, before it is replaced. It is not the place for this: it is bytes that were saved, it
  is meant to stay for 30 days, and the rule that it copies "at no other time" is settled (`docs/decisions.md`).

## What is kept

**One rule: what Marxy would ask about if you closed the window is what it keeps.** The question already has one owner
(`unsaved.ts`), so a reader never has to learn a second idea of "unsaved", and a pasted page you only read is not kept.

**The changes over the file's bytes.** A draft is a list of places: from byte *a* to byte *b* of the file, these bytes stand
instead. One word mended at the top of a 5 MB file and one at its end is two places and a few hundred bytes. The list is kept
up to date from the splices the store already makes, one at a time, so it never reads the file; a place that is undone back to
the file's bytes leaves the list.

With each place go two things that are only for showing it if it cannot be put back: up to 200 bytes that stood just before it,
and the first 4 KB of what it replaced.

**What the changes are over.** The draft says the length and the SHA-256 of the bytes it was made on. That is the rule that
keeps a file safe: a draft goes back only over exactly those bytes. For a file that is not UTF-8 they are the bytes of the text
Marxy edits, which is what the store holds; the file opens to the same ones as long as it is read in the same encoding.

**Whole, in two cases,** and in neither is it a second copy of a file:

- **A scratch document.** It has no file.
- **The file changed or vanished under your changes while Marxy was open.** Marxy holds your version and says so today
  (*Keep my version as a copy*). From then on the bytes you typed on exist nowhere on disk, so the changes alone could never be
  read again. The draft is written whole at that moment.

**What is not kept,** and the Versions panel says so under *Now* while such a file has changes:

- a file whose name says it may hold secrets (`.env`, a private key: `packages/core/src/kind/registry.ts`, the same list that
  keeps them out of search). A password typed there would otherwise be written in a second place;
- a file under a `[deny]` rule of the reader's own in `collection.toml`;
- changes over 16 MB in one document (what Undo holds too), or past 64 MB or 99 documents in all. This one is also said once in a
  notice, because the reader did not choose it.

The undo steps are not kept. Neither are margin notes and tray notes half typed: notes have their own file, written 400 ms
after a change.

## Where, and in what shape

`draft-01` to `draft-99` in the data folder, one per document, beside the versions. A draft is one file so that one flushed
rename makes it whole: a first line of JSON a person can read, then the bytes as they are.

```
{"marxy":"draft","version":1,"path":"/Users/ada/plan.md","time":"2026-12-24T14:32:07Z","run":"9f3c…","over":{"size":48210,"sha256":"…"},"places":[{"from":1201,"to":1207,"text":14,"was":6,"wasAll":6,"lead":80}],"saving":null,"sum":"…"}
<the bytes of every place, one after another>
```

- **Numbers, not names made from the path.** A finished draft is an empty file, and the next one takes its place, so the folder
  holds as many as were ever needed at once and not one per file ever edited. The path is inside.
- **Nothing is written beside your file,** and nothing in the folder of a repository.
- `saving` is the length and SHA-256 of what a save is about to write; see *Already in the file*.
- `sum` is the SHA-256 of the bytes below it. A draft whose sum is wrong is never put anywhere.

## When, and what it costs

| | |
| --- | --- |
| After a change | one second after the last one |
| While changes keep coming | every five seconds |
| At once | when the window loses focus or is hidden, and when Source is left |
| Before a save | once, to stamp the draft with what the save will write |
| A big draft | the next write waits at least twenty times as long as the last one took, so writing is never more than a twentieth of the time |
| Emptied | as soon as the document is saved, undone to what is on disk, or closed with "without saving"; the window's close waits for it as it does for Marxy's other files, 1.5 s at most |

So a crash costs the last second or, in a burst, the last five.

**What one key costs.** Typing in Source reaches the store only when Source is left, and folding it in at each pause would add
undo steps and set the page again. Instead the editor's own record of the change is folded into its record of the changes
since the last fold. That is work on the change, not on the text. A block open in place needs no record: it is at most 64 KB, and at a
pause its text is folded over its own bytes, as leaving it does (`foldSlice`), without leaving it.



| File | One key, folded in | What reading the text out would cost |
| --- | --- | --- |
| 30 KB | 0.008 ms | 0.13 ms |
| 2 MB | 0.007 ms | 7 ms |
| 5 MB | 0.012 ms | 19 ms |

**What one write costs,** off the main thread: 2 ms for a draft of 1 KB or of 100 KB, 5 ms for 2 MB, 20 ms for 16 MB (this PC's
SSD, flushed). The file's SHA-256 is worked out once for each version on disk, also off the main thread: 5 ms at 2 MB, 11 ms at
5 MB. The build measures a key in the running app before and after, at 30 KB and 2 MB.

**Known and left:** an operation that replaces one long stretch (a transform of a whole file) is one place as long as the
stretch. Undo holds the same bytes twice today. The 16 MB limit and the twentieth bound it.

## The next start

After the first text is on the page, never before it, Marxy lists the data folder and reads the drafts it finds. None: nothing
is said, and the start has cost one listing.

**It offers; it does not put back by itself.** Three reasons. The page then shows what is on disk, which is what a reader who
opened a file expects. If the text itself is what brought Marxy down, putting it back unasked would do it again at each
start. And the choice is one key either way. The question is the kind Marxy already uses for unsaved work (*Needs you*): it
stays until answered, takes focus, and Esc is *Dismiss*.

| What is found | What is said | What can be done |
| --- | --- | --- |
| The file is as it was | Marxy closed before your changes to **plan.md** were saved · 3 places, last typed today, 14:32 | Put them back · Throw them away |
| The file is not as it was | **plan.md** changed after Marxy closed, so your unsaved changes cannot go back into it · 3 places, last typed today, 14:32 | Open what you typed · Throw it away |
| The file is not there | **plan.md** is no longer where it was, and Marxy closed before your changes to it were saved · 3 places… | Open what you typed · Throw it away |
| A scratch document | Marxy closed before **a new document** was saved · "Groceries for the…", 340 words, last typed today, 14:32 | Open it · Throw it away |
| Several that are not on screen | Marxy closed before 4 documents were saved: plan.md, notes.md and 2 more | Show them |
| A draft that cannot be read | Unsaved changes Marxy kept (to plan.md, when the name can be read) are damaged and could not be read · the file is as it was | Throw it away |

"Already in the file" below is the one case that is not asked about.

A question about a file stands in the pane that shows the file, when it is shown; a file that is not on screen is asked about
when it is opened. One that is about no open file stands in the pane in front. *Dismiss* means "not now": the draft stays, is
listed in Versions, and is offered again at the next start.

![The file changed since: nothing is put into it](changed.png)

**Put them back** is one splice, one undo step (*Put back unsaved changes*), over bytes found equal to the ones they were made
on. The draft then belongs to the document again: it keeps its own list of places (not the one long splice), its number is
written over with the next change, and it goes when the document is saved. If you have changed the document since the question
came up, it is not done: "You have changed plan.md since · undo that first, or open what you typed". Not "save": a save changes the
bytes the draft was made on, and it could never go back.

**Open it** (a scratch document, or a version kept whole) makes a new document that is unsaved from its first moment: opened
empty, then given the text as one step, because a scratch document born with its text counts as clean and would close without a
question. The draft belongs to it from then on, so a second crash loses nothing.

**Open what you typed** is a scratch page beside the file: each place, the line it stood after, what it replaced and what you
typed, each in a fence to copy from. Marxy does not try to find where the places would go now. The page is only a view: **the
draft stays**, is listed and is offered again at the next start, until you throw it away. The page says so in its first lines.

![What was typed, as a page to copy from](typed.png)

**Throw them away** is the only answer that empties a draft. It says *Thrown away*, with *Undo* on the notice while it shows.

**Already in the file.** Marxy may die between writing your file and emptying the draft, and the next start would then say another
program changed it. So a save first stamps the draft with the length and SHA-256 of what it is about to write. At the next start a
draft whose stamp is exactly the file's bytes (measured as `over` is, on the text Marxy edits) is finished with and is emptied without a word; anything else is asked about.
Looking whether each place "already stands" in the file is not enough: a place that only deletes stands in any file. A stamp that
could not be written does not hold up the save: the worst that follows is a question that need not have been asked. A save that is
refused or fails clears the stamp at the next write, and until then it matches nothing on disk.

**Versions lists them** above *Now*, with or without a document open, so nothing is found only by catching a notice.

![Versions lists what was not saved last time](versions.png)

## When two things meet

| Meeting | What happens |
| --- | --- |
| Two panes on one file | One document, one draft. Text typed in one pane's Source that could not be folded because the other pane's was (Marxy says so today) is a draft of its own: neither is written over the other |
| Two starts, one after the other | Each start's drafts carry its own `run`. A new draft never takes the number of one that is waiting for an answer, even for the same file: both are listed, newest first |
| Two running copies on one data folder | Marxy is one window, and a second launch goes to the first. Where the system cannot promise that (Linux with no session bus), a number is claimed with a write that only makes or only replaces what this copy last wrote there, so neither writes over the other's. The second may offer what the first is still typing; put back, it is a copy, and thrown away, the first finds its file changed and takes a new number |
| The page is reloaded or the web view dies | A new start like any other |
| The disk is full, or the folder refuses | The last whole draft stays. Said once until a write works again: "Marxy could not keep your unsaved changes to plan.md · the disk is full · they are still here, and Save works as before". Tried again at the next change |
| The draft is damaged, or cut short | Its sum is wrong: never put anywhere, said, listed, and yours to throw away |
| A newer Marxy wrote it | Left alone and said |

## What a rename carries along

- **The open document** renamed by Marxy, or by another program and followed: the store moves, and the next write says the new path.
- **A draft waiting for an answer**: a holder in `files/moved.ts` writes its new path, for a file or for a folder it lies in.
- **Save as** saves, so the draft is emptied.
- **Renamed while Marxy was closed**: the file is a new one to Marxy, as it is for the reading place. The draft says the
  old name is no longer there and opens as a page.

## Turning it off, seeing it, throwing it away

- **Settings › Privacy › Keep unsaved changes** (`keep_unsaved`, on): "What you typed and have not saved, kept in Marxy's own
  folder until you save it or throw it away, so that a crash or a flat battery does not take it. Off keeps none, and empties what
  is kept of the documents open now; what waits from an earlier start stays until you answer."
- **Settings › Privacy**, in the list of what is stored: `draft-01` to `draft-99`, how many hold something, their size, and
  *Throw away unsaved changes…*, which asks first.
- **Versions**, as above, one at a time.

**How long.** Until you answer. There is no clock: a draft exists only because something went wrong, each start says so, and a
limit of days would be typed text lost without a word.

## What is said about privacy

Marxy has said "Nothing is written until Save". That sentence becomes: **"Nothing of yours is changed until Save. What you have
typed and not saved is kept in Marxy's own folder until then, so that a crash does not take it."** It changes in the
pull request that makes it untrue, which is the first slice, and in every place that says it:

| Where | What |
| --- | --- |
| `docs/using-marxy.md`, *Editing and saving* and *Closing with unsaved work*; the settings table | the new sentence; what the next start offers; `keep_unsaved` |
| `docs/data-on-disk.md`, the data folder's table, *When a file is renamed*, *Timing*, *Clearing it* | `draft-NN`, which it does not mention today |
| `docs/decisions.md`, *Files and bytes*; `docs/principles.md`, the owners | one line each: what is kept and until when; `drafts/` owns it |
| `frame/head-chips.ts:53`, `commands/transform.ts:259`, `left/panels/search.ts:459`, `line/scopes-rows.ts:349` | "nothing is written until you save" becomes "the file is not changed until you save" |
| `left/panels/versions.ts:209` | *Now*, "not written until Ctrl+S" becomes "not in the file until Ctrl+S" |
| `settings/privacy.ts` | the row in the list of what is stored |

- It is plain text in the reader's own profile, like the versions, and readable by whoever can read those.
- Emptying a file takes the text out of it. It does not scrub the disk, and Marxy does not claim it does.
- Marxy never sends it anywhere. On Windows the data folder is in the roaming profile, which a managed network may copy to a
  server; the versions lie there today, whole files of them. See the first question below.
- Lockdown, which is not built, holds every page at Read. Nothing is typed there, so nothing is kept.

## For the owner

Each has a default that is built if nobody says otherwise.

1. **On by default, and beside the versions?** Yes to both. It is a write nobody asked for, and the harm it prevents is the one you
   count gravest. On a PC whose profile a company network copies, drafts would be copied as the versions are; the other choice is a
   folder that stays on the PC, for both, which is a change to the shell.
2. **Offer, or put back unasked?** Offer. Some editors put everything back without a word; the reasons for asking are above.
3. **Files that may hold secrets?** Not kept, and Versions says so. The other choice loses a line of `.env` in a crash; this one
   never writes a password twice.

## The build

Three pull requests in this order, each leaving the app whole. New code is in `apps/desktop/src/drafts/`. Line numbers are of
`57044cb4`.

### 1. A file's changes survive

What a reader gets: changes to a file, typed in Read, in a block or in Source, are offered at the next start. One that changed
since is left alone, and what was typed opens as a page. `keep_unsaved` turns it off from the first day.

A draft whose file is not on screen, or is gone, is asked about in the pane in front, one after another, until the notice for
several comes with slice 2: none may wait for a file that is never opened again.

| New file | What it owns |
| --- | --- |
| `patch.ts` | the list of places over the disk's bytes, pure: `then(patch, disk, splice)` folds one splice in, joins places that touch, and drops one equal to the disk's bytes; `over(patch, disk)` gives the bytes. No shell, no DOM |
| `record.ts` | the draft's bytes to and from a value: `ok`, `damaged` with why, `newer`. Pure |
| `shelf.ts` | the numbers, over the shell's `readDir`, `peekFile`, `writeFileAtomic`, `writeFileNew`. A new number is made with `writeFileNew`; an empty one is taken, and one of its own written over, with `writeFileAtomic` and `expected`. Refused as `changed` or `exists`: take the next number. One write at a time |
| `keeper.ts` | follows the stores as `versions/recorder.ts` does (`content.onDocumentChange`, `onSplit`), the pauses, the stamp, the emptying, the failure said once |
| `offer.ts` | reads the shelf after `measure.ready`, matches a draft to the document a pane shows, asks, answers |
| `typed-page.ts` | the page's text; a fence longer than any run of backticks in it (`fenceFor`, `commands/compare.ts`) |

| Changed file | How |
| --- | --- |
| `source/editor-cm6.ts` | an update listener composes each `ChangeSet` onto the ones since the text last equalled the buffer, beside the `Text` it began from; `replaceBuffer` starts it again. `typed()` gives the places in the buffer's bytes: a position, plus one per line before it where the separator is two characters, plus the BOM, through `sourceTextOf(buffer).offsets`; the inserted text in the file's separator, through `encodeSourceText`. No text of the whole file is made |
| `commands/block-edit.ts` | `typed()` on the session: `foldSlice` over its range |
| `view/rendered-view.ts` | passes `typed()` on, with the buffer it is over, and a word that something was typed. The file is held to its size: a few lines |
| `document/store.ts` | only the stamp: `StoreIo.beforeSave?(bytes)`, awaited before the write and bounded in time like `beforeOverwrite`. Everything else is heard through `subscribe` |
| `pane/index.ts` | installs the keeper beside the version recorder |
| `startup/exit-flush.ts` | through `app.ts`: the keeper is one more thing to flush |
| `packages/theme/src/config.ts`, `settings-schema.ts` | `keep_unsaved` |
| `settings/privacy.ts` and the documents and strings above | the words |

Things to mind, each found while designing:

- **An undo, a redo or a fold is one splice** from its first change to its last, so a Source session with a word at each end folds
  as one long place. When a view's `typed()` places give exactly the bytes the fold did, take those instead; the editor keeps its
  last record until the next key, because the page may have started it again before the keeper hears.
- **Two panes can hold different Source text of one file** (`sourceHeldApart`). The editor's record is over the buffer it was
  given, which is then no longer the store's. Keep the list of places by buffer (a `WeakMap` on its bytes); if there is none, or a
  save has moved the disk, fold that pane's whole text over the disk's bytes. It is rare, and the one time the file is read whole.
- **After a save the disk is new bytes**: the list is empty, and an undo makes places over the new disk. After a reload it is
  empty too.
- **"Without saving"** closes the store or leaves it to another; the keeper must empty the draft only when the reader said so or
  the last holder closed the store by their act, never because the page is going away. `close.ts` tells it (`discarded`, and a
  leave answered *without saving*).
- `writeFileAtomic` in the memory shell takes a test's refusal meant for a save; it already leaves `versions-*` alone and has to
  leave `draft-NN` alone too.
- A range from a draft may cut a character (bytes that are not UTF-8): widen it to whole characters over the disk's bytes before
  `apply`.

Tests:

| Test | Holds |
| --- | --- |
| `patch.test.ts`, property | random splices, undos, redos and saves over LF, CRLF, mixed endings, a BOM and stray bytes: at each step `over(patch, disk)` is the buffer, exactly |
| the same, for typing | random editor transactions: the places from `typed()` put over the buffer give what `foldText` gives, and a CRLF file gains no lone LF |
| `scale` | a splice into a 5 MB file costs what it costs in a 50 KB one |
| `record.test.ts` | round trip; each byte damaged or cut off is `damaged`, never a different draft; a newer version is left alone |
| `shelf.test.ts` | a write refused, failed or torn at each step leaves the last whole draft; two shelves on one folder never write over each other; an empty number is used again |
| `test/keep-unsaved.test.mjs`, in the browser | type in Source, kill the page with no close event (the shell's files live in the test, not in the page), start again on the same files, press *Put them back*, read the document's bytes, and see that the file was not written. Again in a block, and in Read with a verb |
| the same file | the file changed between the starts: nothing put back, the file is the other program's byte for byte, the page holds what was typed, and the draft is still there at a third start. A draft that only deletes, over a changed file, is asked about |
| | saved, closed "without saving", undone to the disk, and `keep_unsaved = false`: no draft holds anything |
| | killed between the file's write and the emptying: nothing is asked |
| | a disk that refuses: said once, the save still works, a later write clears it |
| `check:tauri`, a new case | the process killed in the middle of typing and started again on the same data folder |
| numbers | a key in Source at 30 KB and at 2 MB in the running app, before and after, the same way; a pause's write at both |

### 2. Everything else that can be unsaved

Scratch documents (kept whole, with their label and the folder their Save as opens in), the held stores (`left/held.ts`,
`onHeld`), a file that changes or vanishes under the reader (`store.conflict()`: the draft becomes whole), the holder in
`files/moved.ts`, and the notice for several documents. Until slice 3 *Show them* opens the first file, whose own question
stands in its pane, and names the others.

Tests: a scratch document killed and opened again is asked about when closed, and survives a second kill; a replace over three
files, killed, is offered as three; a conflict killed offers the reader's whole version; a rename of the open file, of a file
waiting for an answer and of the folder it is in; two drafts of one file.

Files: `drafts/`, `left/held.ts` (nothing, if `onHeld` is enough), `document/scratch.ts` or `pane/index.ts` for the document that
is opened empty and then given its text, `pane/index.ts` for the holder.

### 3. Seen, and thrown away

*Not saved last time* in Versions, drawn with no document open too (today the panel stops when there is no path); *Throw away
unsaved changes…* in Settings › Privacy, asked first as *Clear all versions…* is; the "not kept" lines under *Now* with why.

Tests: each row's verbs; *Throw away* and its *Undo*; the counts and sizes in Privacy; the reason under *Now* for `.env`, a
`[deny]` rule and changes too large.

Files: `left/panels/versions.ts`, `frame/model/versions.ts`, `settings/settings.ts`, `settings/privacy.ts`, `drafts/`.
