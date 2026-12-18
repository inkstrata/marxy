# What the app says about a file: a rule, and today's words beside proposed ones

The owner's report of 17 December: "the prose and 'why' guesses throughout the app … too verbose and needs principles
of UX progressive disclosure of info" (`../2026-12-17-owner-triage/`). This is the design pass that report asked for.
Part 1 is a rule. Part 2 sets today's words beside the words the rule gives, surface by surface, for the owner to rule
on. Part 3 is the build rows it ends in. Nothing in the app changes here. The rule goes into `docs/` with the first
build row, so the docs never describe words the app does not yet say.

Every quote in Part 2 is from the code at `origin/main` 4a324758 (file and line given). `<name>` marks a part filled in
at run time.

## What is wrong today, in five lines

- **Reasons come first and in full.** The file card's `why` row is two to four sentences of hex, percentages and
  extensions. The Metadata hero says "Read so because …". The encoding note ends with its verdict.
- **The source says nothing.** The Reading card says "from its first bytes and its name" for every file with a known
  signature, whichever of the two decided (`viewers/cards.ts:52`). The table viewers say it always (`table-cards.ts:54`).
- **Some verdicts are wrong.** The Facts card says "not text · starts 25 50 44 46" for a PDF the app reads
  (`cards.ts:107`). The card's encoding row can say "not text · 0 % of the first 4,096 bytes are outside printable
  text" (`file.ts:122`).
- **One fact, many wordings.** The missing reading has six phrasings, sizes have four formats, and six word lists name
  the same kinds differently ("a spreadsheet", "a workbook", "A workbook").
- **Jargon reaches the reader**: "pdf.js could not read it", "a nested bomb is never walked", "sqlite_master",
  "NUL", "EFI PART", and a raw detector signal from `metadata.ts`'s `because()`.

## Part 1: the rule

1. **The verdict first, in a line.** Lead with what the file is, in words a person uses: "PNG image", "Sketch
   design file", "SQLite database", "Bytes, your choice". Reasons and facts come after it, never before.
2. **Where the verdict came from, in a word or two:** *from its name*, *from its first bytes*, *from its shape* (prose,
   verse, a log), *your choice*. Name only what decided. When the name and the bytes disagree, say so in one clause
   ("its name says .png, its bytes say ZIP"), because then it matters.
3. **Three degrees of certainty, no others.** Plain for what the bytes prove ("PNG image"). *Probably* for a guess from
   the name or the shape. *One of* when the name fits several kinds. No "seems", "likely", "appears" or "may be".
4. **Reasons one step away.** Past the verdict and its source, every reason is behind a disclosure (*Why?*) or in
   the Metadata panel. A surface shows at most one sentence before the disclosure.
5. **A number only where it decides something.** Size goes in a fact row, not a sentence. A limit is named only when
   the file is past it, and then once: "Too large to colour: 5.1 MB". Hex belongs in the first-bytes row and X-ray. The
   reasons can say "it is not text"; the counts behind that are for the disclosure.
6. **One word for one thing.** One name per kind in every list. One size format: `5.1 MB`, with the exact bytes in a
   tooltip. One phrase for no reading: **No reading**, and "Marxy has no reading for <kind>" in the one sentence that
   explains it.
7. **End on what the reader can do,** named as its button or key: "Open", "Read as…", "r reads it another way".
   One action, not a menu in prose.
8. **The reader's words, not ours.** No library names (pdf.js), no internals (sqlite_master, detector ids, "bomb",
   NUL), no byte-level terms outside the bytes rows. Marxy's house style stays: full words ("cannot"), plain
   sentences, no exclamations.

## Part 2: today and proposed, surface by surface

Each table has three columns: where the text is and when it shows, the text today, and the proposed text. "Why?"
marks the disclosure the reasons move behind.

### 2.1 The file card (`viewers/card.ts`, `viewers/file.ts`)

Today the card reads: kicker, name, folder, actions, then rows *size*, *kind*, *why* (two to four sentences),
*encoding*, *first bytes*, *modified*, *created*, then a note. Proposed: kicker, name, folder, actions, **one verdict
line with its source**, a *Why?* disclosure, then the fact rows *size*, *first bytes*, *modified*, *created*. The
*encoding* row goes: its only content is the text test, which belongs in *Why?*. The closing note "The app reads it
and changes nothing…" moves to the disclosure's foot, said once.

| where, when | today | proposed |
|---|---|---|
| `card.ts:150` kicker, no reading | No reading for this file | No reading |
| `file.ts:87` kind row, signature known, no reading | PNG, which the app has no reading for | **PNG image** · from its first bytes. Marxy has no reading for it. |
| `file.ts:87` kind row, nothing known | binary data the app has no reading for | **Unknown kind** · not text, and nothing in its name or first bytes says more. |
| same, after F58 (a tier-1 name) | binary data the app has no reading for | **Sketch design file, probably** · from its name. Open opens it in Sketch. |
| `file.ts:135-141` why row, PNG | Its first bytes, 89 50 4E 47 0D 0A 1A 0A, are the PNG signature. The name agrees: .png. | Why?: Its first bytes are the PNG signature, and the name agrees. |
| `file.ts:136,140,145` why row, unknown | Its first bytes, 00 01 FF … (“…”), match no format the app knows. The name ends in .xyz, which names no kind the app reads. 37 % of the first 4,096 bytes are outside printable text, so it is not text. | Why?: Its first bytes match no format Marxy knows. Nor does its name, .xyz. It is not text: about a third of its first 4 KB is not printable. |
| `file.ts:144` NUL case | The first 4,096 bytes hold 3 NUL bytes, and 12 % of them are outside printable text, so it is not text. | Why?: It is not text: its first 4 KB hold bytes that text never does. |
| `file.ts:122` encoding row | not text · 0 % of the first 4,096 bytes are outside printable text | (row removed; the test is in Why?) |
| `card.ts:86` chosen bytes, has a reading | You chose its bytes; it reads as Markdown. r reads it another way. | **Bytes, your choice** · it reads as Markdown. r reads it another way. |
| `card.ts:183` note | The app reads it and changes nothing. The bytes are beside it, every one, as they are on disk. | (at the foot of Why?) Marxy only reads it. The bytes beside it are exactly what is on disk. |
| `index.ts:73` encrypted-looking .db | probably an encrypted database | **Encrypted database, probably** · its name says .db, its bytes are not SQLite. Why?: the bytes are spread evenly, as encrypted data is; Marxy does not ask for database keys. |
| `index.ts:216-219` -wal/-shm | Its name is <db> with -shm after it: the index SQLite keeps beside a write-ahead log, rebuilt whenever a database opens. It holds nothing to read. | **SQLite shared-memory index** · from its name. Nothing to read; Open <db> reads the database. |

### 2.2 The Reading card (`viewers/cards.ts`, `table-cards.ts`)

| where, when | today | proposed |
|---|---|---|
| `cards.ts:51` guessed | guessed from its first bytes; the name did not say | from its first bytes (its name did not say) |
| `cards.ts:52` any signature | from its first bytes and its name | from its first bytes, *or* from its name, whichever decided; both only when they agree and the name alone would not have |
| `cards.ts:52` no signature | from its first bytes: no format the app reads | not text, and no format Marxy knows |
| `table-cards.ts:54` always | from its first bytes and its name | as `cards.ts`, from the same helper |
| `card.ts:231` shownAs, no reading | no reading · a file card and the bytes | Shown as **its bytes** · no reading |
| viewers' other-way button (7 copies) | Show the file card and the bytes instead | Show the bytes |

### 2.3 The Facts card (`viewers/cards.ts:98-113`)

| where, when | today | proposed |
|---|---|---|
| `cards.ts:107` every binary viewer | bytes: not text · starts 25 50 44 46 | first bytes: `25 50 44 46` (no "not text": it is said of PDFs and fonts the app reads) |
| `cards.ts:111` size | 48.0 KB · 49,152 bytes | 48 KB (exact bytes in the tooltip) |

### 2.4 The Metadata panel (`left/panels/metadata.ts`)

| where, when | today | proposed |
|---|---|---|
| `:579` hero, no reading, signature | No reading / Shown as its bytes. It begins like PNG, which this app has no page for. | **No reading** / PNG image, from its first bytes. Shown as its bytes. |
| `:579` hero, nothing known | No reading / Shown as its bytes. Nothing in the first bytes or the name says what it is. | **No reading** / Unknown kind. Shown as its bytes. |
| `:578` chosen | Bytes / The file as it is stored, because you asked for it. Read as, below, puts the reading back. | **Bytes, your choice** / Read as, below, puts the reading back. |
| `:650` failed | Not opened / This file could not be opened; The file says why. | **Not opened** / The page says why. |
| `:335` by extension | Read so because its name ends .rs. | From its name (.rs). |
| `:334` verse/prose | Read so because its short lines and stanzas: a guess from its shape, not its name. | Verse, probably · from its shape (short lines, stanzas). |
| `:330` Markdown past 5 MB | Shown as lines, as the file writes it: it is 5.3 MB, and past 5 MB Markdown is rendered only when asked, as that parses the whole file. Show rendered (g r) | Shown as lines: too large to render at once (5.3 MB). Show rendered (g r) |
| `:96-103` `because()` fallback | <raw detector signal> (<at>) | never shown raw: each signal gets words, and a test fails on a signal without them |
| `:616-621` Tried rows | will not decode: byte 9F at 1,204 | not UTF-8 (offset in the tooltip) |

### 2.5 The encoding note (`frame/encoding.ts:120-150`)

| where, when | today | proposed |
|---|---|---|
| guessed encoding | It is not UTF-8: the byte 9F at offset 1,204 (line 31, column 12) cannot start a UTF-8 character, and no BOM says otherwise. Its 212 bytes above 7F are 14 different values, … So it is read as Windows-1252, … Read with encoding… tries others. | **Windows-1252, probably** · it is not UTF-8, and its accented letters read cleanly as Windows-1252. Why?: (today's reasons, unchanged, verdict sentence removed) |
| BOM | It starts FF FE, the byte-order mark of UTF-16, little-endian: two bytes to a character, the low byte first. Notepad and PowerShell 5 write it. | **UTF-16** · from its byte-order mark. Why?: the rest of today's sentence. |

### 2.6 Archives (`viewers/archive-lede.ts`, `core/viewer/archive.ts`)

The lede's facts stay; the change is order and repetition. F60 redesigns the size breakdown, so this pass fixes only
the words.

| where, when | today | proposed |
|---|---|---|
| `archive-lede.ts:38` normal | A ZIP archive: 412 files in 38 folders. 20.0 MB in the file, 61.3 MB unpacked. | **ZIP archive** · 412 files in 38 folders, 61 MB unpacked. (packed size in the Archive card) |
| `archive-lede.ts:27` empty | A ZIP archive with nothing in it: it holds no entries. 22 bytes in the file. | **Empty ZIP archive.** |
| `archive-cards.ts:34` format row | tar.gz | tar, gzipped (the lede's word) |
| `archive-nested.ts:30` | An archive three levels down is not listed, so a nested bomb is never walked. | Not listed: Marxy opens archives two levels deep, no further. |
| `archive.ts:182-189` entry bar | over the 16.0 MB an entry opens with | too large to open from the archive (16 MB at most) |
| `archive-care.ts:70-91` | (care sentences) | unchanged: each already leads with what is wrong |

### 2.7 Media, images, fonts, PDFs, books (`core/viewer/media.ts`, `viewers/*.ts`)

| where, when | today | proposed |
|---|---|---|
| `core media.ts:208-228` cannot play | heading "This system cannot play ProRes in a .mov", then: The facts here are read from the file’s own boxes: ProRes at 1920 × 1080, 25 frames a second, with PCM sound, 12 s long. ProRes is an editing format; … | heading unchanged. Line: ProRes is an editing format, and this system has no decoder for it. Why?: the facts and where they were read |
| `core media.ts:84` media line | MP4 · H.264, 1920 × 1080, about 29.97 frames a second · AAC, stereo, 48000 Hz · 2 min 5 s | MP4 video · 2 min 5 s · 1920 × 1080 (the rest in the Media card) |
| `pdf.ts:91,114` | pdf.js could not read it: <err> | Marxy cannot read this PDF. Why?: <err> |
| `font.ts:112-116` past 30 MB | kicker "A font past 30 MB", line "Fonts are drawn up to 30 MB; this one is 42 MB. Open it in your default app to see it." | kicker **Too large to draw** · line: 42 MB; Open shows it in your font viewer. |
| `book.ts` caps | chapters up to 16 MB each, read through the zip reader; 128 MB of XHTML in all; 20,000 entries | (caps move behind Why?; the visible cap is "large books read in part") |
| guessed head, 5 copies | <kind> · guessed (title: Read from its first bytes: its name does not say what it is · Metadata says why) | one helper; the same words, said once in code |

### 2.8 Places, the head and notices

| where, when | today | proposed |
|---|---|---|
| `places.ts:62-75` note | no reading: bytes | no reading |
| `places.ts:72` guess | Report, guessed | Report, probably |
| `selection/view.ts:543` | That file is not text · nothing was opened. | Not opened: <name> is not text. Enter on it opens its card. |
| `failed-why.ts:14` | It is not a file: a folder, a pipe or a device cannot be opened. | unchanged (already verdict first) |

### 2.9 One vocabulary

Six lists name the same kinds (`viewers/file.ts:51` ROW_WORDS, `frame/model/places.ts:14`, `core/viewer/
archive-reading.ts:43`, `read-as/ladder.ts:30` VIEWER_NAMES, `ladder.ts:46` KIND_NAMES, `file.ts:93`
TEXT_ROW_WORDS). Proposed: one table in core, giving each kind a noun ("workbook"), a title form ("Workbook") and
a verdict form ("Excel workbook" where the format is known). Every list reads from it, and a test fails when a
reading id has no entry. Today's disagreements it settles:

| kind | today, by list | proposed |
|---|---|---|
| sheet | a spreadsheet · a workbook · A workbook | workbook |
| book | a book (EPUB) · a book · A book | book (EPUB in the format row) |
| media | audio · video · a recording · A recording | audio / video (recording only where it can be either) |
| no reading | no reading for this file · No reading · no reading: bytes · no reading found · has no page for | No reading |

## Part 3: the build rows

The pass ends in the rows below, in this order. The first carries the rule into `docs/principles.md`, and each later row is
checked against it. B104, B108 and B158 are taken in where they touch the same lines.

| row | what | size |
|---|---|---|
| F94 | One vocabulary: the kinds table in core, and one size helper (`5.1 MB`, exact bytes in a tooltip) every surface uses; takes in B104. The rule into `docs/principles.md` | M |
| F95 | The file card and the Reading and Facts cards: verdict line with its source, *Why?* disclosure, the encoding row and repeated hex gone, "not text" said only of files that are not; takes in B108's card half | M |
| F96 | The Metadata panel: heroes verdict-first, "Read so because" gone, `because()` never raw, the failed hero fixed; takes in B108's Metadata half | S |
| F97 | The encoding note verdict-first, reasons behind *Why?* | S |
| F98 | Archives, media, fonts, PDFs and books: ledes and cannot-lines verdict-first, limits said once, no library names or "bomb"; takes in B158 | S |

F58 (names for files Marxy cannot read), F59 (kits that cannot act) and F60 (zip sizes) write their words by this
rule once F94 lands.

## The owner's ruling

The owner approved the report as written on 18 December 2026 ("Approve as written"):

1. the rule as written;
2. "No reading" as the one phrase, and "Unknown kind" for a file nothing identifies;
3. "probably" after the noun ("Verse, probably");
4. the file card's encoding row moved into *Why?* and its closing note to the disclosure's foot;
5. the media line cut to format, length and size.

F94 writes the rule into `docs/principles.md`; the proposed words in Part 2 are the words to build.
