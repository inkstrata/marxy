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

**"In every open tab" is not so.** A tab that is not in front holds no unsaved text: leaving a changed document asks first,
and only clean stores are kept warm (`close.ts`, `document/registry.ts`). So unsaved text is in at most two panes, in the held
stores, and in whichever of those is a scratch document. The build follows those and needs nothing for tabs.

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
{"marxy":"draft","version":1,"path":"/Users/ada/plan.md","time":"2026-12-24T14:32:07Z","run":"9f3c…","over":{"size":48210,"sha256":"…"},"places":[{"from":1201,"to":1207,"text":14,"was":6,"lead":80}],"sum":"…"}
<the bytes of every place, one after another>
```

- **Numbers, not names made from the path.** A finished draft is an empty file, and the next one takes its place, so the folder
  holds as many as were ever needed at once and not one per file ever edited. The path is inside.
- **Nothing is written beside your file,** and nothing in the folder of a repository.
- `sum` is the SHA-256 of the bytes below it. A draft whose sum is wrong is never put anywhere.

## When, and what it costs

| | |
| --- | --- |
| After a change | one second after the last one |
| While changes keep coming | every five seconds |
| At once | when the window loses focus or is hidden, and when Source is left |
| A big draft | the next write waits at least twenty times as long as the last one took, so writing is never more than a twentieth of the time |
| Emptied | as soon as the document is saved, undone to what is on disk, or closed with "without saving"; the window's close waits for it as it does for Marxy's other files, 1.5 s at most |

So a crash costs the last second or, in a burst, the last five.

**What one key costs.** Typing in Source reaches the store only when Source is left, and folding it in at each pause would add
undo steps and set the page again. Instead the editor's own record of the change is folded into its record of the changes
since the last fold. That is work on the change, not on the text:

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

A question about a file stands in the pane that shows the file, when it is shown; a file that is not on screen is asked about
when it is opened. One that is about no open file stands in the pane in front. *Dismiss* means "not now": the draft stays, is
listed in Versions, and is offered again at the next start.

![The file changed since: nothing is put into it](changed.png)

**Put them back** is one splice, one undo step (*Put back unsaved changes*), over bytes found equal to the ones they were made
on. If you have changed the document since the question came up, it is not done: the notice says to save or undo those first,
and the draft stays. The draft then belongs to the document again and goes when it is saved.

**Open what you typed** is a scratch page beside the file: each place, the line it stood after, what it replaced and what you
typed, each in a fence to copy from. Marxy does not try to find where the places would go now. A draft that was kept whole
opens as your whole version.

![What was typed, as a page to copy from](typed.png)

**Throw them away** empties the draft and says *Thrown away*, with *Undo* on the notice while it shows.

**Already in the file.** Marxy may die between writing your file and emptying the draft. The file is then not the one the draft
was made on, and it would be wrong to say another program changed it. When every place already stands in the file, at the
place it would have, the draft is finished with and is emptied without a word.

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
typed and not saved is kept in Marxy's own folder until then, so that a crash does not take it."** It changes in
`docs/using-marxy.md`, `docs/data-on-disk.md`, the settings page and `docs/decisions.md`, in the pull request that makes it true.

- It is plain text in the reader's own profile, like the versions, and readable by whoever can read those.
- Emptying a file takes the text out of it. It does not scrub the disk, and Marxy does not claim it does.
- It is never sent anywhere. On Windows the data folder is in the roaming profile, which a managed network may copy; so are the
  versions today.
- Lockdown, which is not built, holds every page at Read. Nothing is typed there, so nothing is kept.

## For the owner

Each has a default that is built if nobody says otherwise.

1. **Is it on by default?** Yes. It is a write nobody asked for, and the harm it prevents is the one you count gravest.
2. **Offer, or put back unasked?** Offer. Some editors put everything back without a word; the reasons for asking are above.
3. **Files that may hold secrets?** Not kept, and Versions says so. The other choice loses a line of `.env` in a crash; this one
   never writes a password twice.

## The build

Each slice leaves the app whole, and has the test that proves it.

| | What a reader gets | What is in it |
| --- | --- | --- |
| 1 | Changes to a file, typed in Read, a block or Source, survive; the start offers them; a file that changed since is left alone and what was typed opens as a page | `drafts/`: the list of places (`patch.ts`, no DOM), the file's shape (`record.ts`), the numbers and writes (`shelf.ts`), what follows the documents (`keeper.ts`), the offer (`offer.ts`), the page (`typed-page.ts`). The editor's record of its changes. `keep_unsaved` and the line in Privacy's list, so that what is written can be turned off from the first day |
| 2 | So do scratch documents, files changed by a replace and shown nowhere, a file that changed under the reader; a rename carries a draft along | the whole form, `left/held.ts`, the `files/moved.ts` holder, the several-documents notice |
| 3 | Seen and thrown away from Versions and Settings; the words everywhere | the Versions section, *Throw away…*, *Now*'s "not kept" lines |

**Proof.**

- A browser test types in Source, kills the page without a close, starts a new one over the same disk, presses *Put them back* and
  reads the document's bytes; then the same with the file changed between the two starts, and the file's bytes are exactly the other
  program's.
- A property test: random splices, undos and saves, and at each step the draft put over the file's bytes is the buffer, exactly;
  for LF, CRLF, mixed endings, a byte order mark and bytes that are not UTF-8.
- Every write of the shelf cut off, refused or damaged in turn: the last whole draft is still there, or it is refused and said.
- The real window (`check:tauri`): the process is killed in the middle of typing and started again on the same folder.
- A key in Source at 30 KB and 2 MB, before and after.
