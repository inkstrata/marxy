# What has been decided

The decisions Marxy is built on, one line each, as they stand now. Whoever makes a decision inside the
bounds of [direction.md](direction.md) adds its line here in the same pull request. One that changes is
rewritten in place, with its new date; git has the old wording. A date is the day it was ruled; a line
without one is older than this list.

A settled line is not asked about again unless something new is known. The numbered decision records of the
architecture before November 2026 are at the tag `archive/pre-reader-2026-11-26`; they explain how things
came to be and bind nobody.

## Files and bytes

- The bytes are the document. Every change is a splice over a byte range; line endings, byte order marks and
  encodings stay as they were found.
- A save replaces the file in one step, and is refused when the file changed on disk since it was read.
- Typed text lost without a word is the most serious kind of bug, whatever caused it. (18 Dec 2026)
- A document is held once per window: two panes on one file share its unsaved changes.
- An open file moved onto the path of another open one is that path's document. The one before it is let go, or, when it was
  typed in, kept as a new document with no file; neither is written over the other. (25 Dec 2026)
- What is typed and not saved is kept in Marxy's own folder until it is saved, undone or let go, and offered at the next
  start. It is never put over bytes it was not typed on, and nothing about it writes to the reader's file. (24 Dec 2026)
- An earlier copy is kept before Marxy saves over a file and before an outside change replaces it, and at no
  other time. Marxy keeps no record of what was read.
- When another program rewrites an open file, the page says so in a word and nothing moves; `w` marks the changes
  where they stand. They are measured from what the reader last saw, however many rewrites ago, held in memory and
  gone with the tab. A log or a transcript that grows says nothing. (24 Dec 2026)
- Marxy may say what changed, in the file on screen and among the reader's files. The November 2026 ruling against
  reporting it is withdrawn. What is current comes first, with a quick way back to an earlier working state; text not
  yet saved keeps the protection above. (1 Jan 2027)
- Marxy may delete, treated with rigor. (17 Dec 2026) To the system's trash, said as it happens and undoable;
  which verbs belong here at all is in [direction.md](direction.md#a-reader-not-a-file-manager).

## The page

- Paragraphs are set ragged right by Marxy's own total-fit breaker, with hyphenation and hanging punctuation.
  A look may ask for justified text, which the engine sets.
- Dark is the first scheme drawn; light meets the same contrast floors.
- The column sits at an offset, with room after it for notes and wide tables; code and logs fill the pane.
  (13 Dec 2026)
- The reading place is a byte in the file, so it survives an edit, a theme and a resize.
- A file of 1 to 5 MB is an ordinary file.
- Speed is measured and recorded. A test fails on a time only when the time is what the test is for.

## Kinds and words

- One Markdown parser and one sanitiser, both in `packages/core`.
- A kind is told from a file's shape, never from who or what wrote it.
- A report is told by three of six signs, no word among them. An essay that shows code and a page of links stay
  articles; the reader's choice, a name and front matter come first. (24 Dec 2026)
- HTML is held to the same standard as Markdown. (17 Dec 2026)
- A written name leads to one place, a list, or nothing, and never to a guess. A page looks for it in its own repository;
  only the Line looks in every place. A link's own address comes first, with its refusals. (24 Dec 2026)
- `plan.md:68` in a link is the file beside the page at a line, though a scheme may hold dots: a name, a dot, an ending and
  only digits after the colon. It goes into the page as `./plan.md:68`, never as written. (25 Dec 2026)
- A name in a page's text that leads somewhere has dots under it, in the text's own colour, and opens beside, unless it cites
  a line (next); a link has a line and the link's colour, and opens in its place. A name that leads nowhere is not marked.
  (24 Dec 2026)
- One that cites a line, in a paragraph, a list or a heading, shows that line below it when pressed, by a click, Enter or
  Space, and folds it when pressed again. Mod+click, and Go in its menu, open the file. (2 Jan 2027)
- A name in an agent's session is read from the folder the session says it was in, not from beside its file. That folder is a
  claim: it counts only inside one of the reader's places, and gives no look at a file the index leaves out. (25 Dec 2026)
- A middle click on a link is Mod+click: the other pane, as a browser's other tab. (25 Dec 2026)
- What the app says about a file leads with what it is. "No reading" and "Unknown kind" are the phrases, and
  "probably" comes after the noun. (18 Dec 2026)

## The window

- One window, two panes, tabs.
- A part of the app takes its places from five: Rail, Drawer, Page, Side and Foot. Such a part is a kit; an
  optional one is off until it is switched on, and `proposals` in `config.toml` says so. (8 Dec 2026)
- The Foot holds the siblings a page shows one at a time, and dials. Nothing else goes there. (8 Dec 2026)
- The app's own pages are pages: a tab, Back, a place beside. (8 Dec 2026)
- A look is chosen, tuned and made in the Look kit, on the page the reader has open: the looks in the Drawer, the dials in
  the Side. What is only being seen (a look tried, Before, day or night) writes nothing. (12 Dec 2026)
- A look saved from a page a rule gives its look stays on that page: the rule takes the new look, and the window keeps
  what it wears. (12 Dec 2026)
- While a look paints the page, its size, measure, theme and light or dark are the look's. Every key and command for them
  changes whichever paints the page, Settings offers no control for what the look has set, and a theme chosen takes the
  page back. Nothing is written to `config.toml` that the page does not show. (25 Dec 2026)
- A page of a heavy file is never styled again for something only being shown: its screen stands in for it. (24 Dec 2026)
- One chord means one thing in one place. Every command's chord can be changed, in the settings file, under
  the command's stable name. (17 Dec 2026)
- Every right-click in the window opens Marxy's menu, and a file has one menu wherever it is shown.
  (17 Dec 2026)

## Files around the page

- The explorer is columns, with a table beside them for sorting. It belongs to Places and has no button of its
  own. One row is selected at a time; columns scroll sideways. (10 Dec 2026)
- A file is read when the cursor rests on it, up to about 2 MB. One kept online is never fetched unasked.
  (10 Dec 2026)
- Each device reads its own disk. (10 Dec 2026)
- An agent's session goes by the title it gives itself, its file's name beside it. The title is read from the file's end,
  only once a row has shown the session and again when it changes, and only in the reader's places. (24 Dec 2026)
- A folder inside another place stays a place of its own. A file in both is listed and counted once, under the nearer;
  the Line writes it from the first folder in its scope that holds it. (25 Dec 2026)
- A repository's history is read with three plumbing calls to `git` in an emptied environment, so nothing the
  repository names is run. Marxy writes nothing to a repository.

## Trust and the network

- Nothing in a file runs because the file was opened. (17 Dec 2026, replacing "nothing in a file is ever
  run") Run is a press per file, in a frame that keeps no origin, with no network. Run online is a later step
  of its own, host by host.
- The offer to run a page stands above it, in Marxy's own line, and is kept for that file until Stop takes it back. A page
  runs as the reader has it, unsaved changes included, and reads only the files of its own folder. (2 Jan 2027)
- The web view itself is given no network on Windows and Linux, since a page that runs has ways out that no page policy
  governs (WebRTC in Chromium, a `preconnect` link in WebKitGTK). Where a way out is known and open, as WebRTC is on macOS,
  no page runs. The price on Windows is that the engine cannot fetch its own hyphenation lists, so
  on a new install a look that justifies is justified without hyphens there. (2 Jan 2027)
- The shell answers a command only for the app's own address, whatever Tauri counts as local. Every command goes
  through that one check, so no plugin's command is granted to the page. (24 Dec 2026)
- Raw HTML and remote images are granted per file, and an image's host by name.
- One piece of code reaches the network: the fetch of a remote image the reader allowed.
- Marxy calls no model. AI reaches Marxy through files. (17 Dec 2026)
- On Linux a player plays from a file the shell hands to a file input of the page's own, since WebKitGTK's player reads no
  scheme of ours before 2.54.5. No local web server, which every program on the machine could reach, and no `file:`
  address, which would open the disk to a page. (25 Dec 2026)
- Marxy adds no way in of its own to a release for a test: what the window check needs inside the app is behind a cargo
  feature that a release does not compile with. The web views' own stay as their makers ship them (WebView2's debugging
  port, WebKitGTK's automation): each is off until an environment variable is set before Marxy starts. (25 Dec 2026)
- Lockdown holds every page at Read and closes each way out of the file; an administrator can lock it on. The
  system's own confinement comes later, Linux first. (17 Dec 2026)
- No plugins. `[[command]]` runs the reader's own programs.

## Platforms and releases

- Tauri 2 and each system's own web engine, behind the `Shell` interface.
- MIT, with permissive dependencies and fonts under the SIL Open Font License.
- 0.2.0 is a pre-release for Windows, macOS and Linux, unsigned. (19 Dec 2026)
- A tag publishes a release, on a commit whose `ci` is green. A failed build leaves a draft and publishes
  nothing.
- `ci` runs nothing on a Mac for now: GitHub often had no machine, and each job it dropped held every merge. The
  owner decides when the job comes back; until then it is run by hand before a tag. (24 Dec 2026)

## How it is built

- Agents build. Someone who did not write a change, on another model, reviews it. A script merges on the
  record of both. The owner approves what touches the trust boundary, the automation or the direction page.
- A rule worth having is a check. Where the code already breaks it, the check holds a count that may only
  shrink.
- A new idea is shown to the owner as a working demo before it is built, and only the owner approves one. Five wait at most; one
  nobody answers goes on waiting, and a denied one is not shown again. They are not questions, and do not count as such. (1 Jan 2027)
- A question goes to the owner only when [direction.md](direction.md#how-things-get-decided) says it must.
- The automation's code stays under 1,500 lines. One of about 10,000 was built and torn out in September 2026.
