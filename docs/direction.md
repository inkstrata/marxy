# Where Marxy is going

The owner's page: what Marxy is for, where it stops, and what it builds next. Work is planned inside it.
Changing it is a pull request of its own that the owner approves; nobody widens it as a side effect of a
feature. What has already been settled inside these bounds is in [decisions.md](decisions.md).

## What it is for

Marxy is where you read what is on your disk, above all what a machine wrote for you: plans, reports,
reviews, transcripts, patches, logs. It sets them so they can be read in full, lets you follow what they
point at, and never changes a byte you did not change.

Four promises. When two pull against each other, the earlier one wins.

1. **The file is safe.** Exact bytes, atomic saves, every change undoable.
2. **The page is worth reading.** Type, measure and order chosen for the kind of file it is.
3. **It opens now.** A small file at once, a large one before you wonder.
4. **It stays here.** No account, no telemetry, nothing sent anywhere.

## A reader, not a file manager

One question settles most cases: **would you do this to a file you have not read?** If so, it is file
management, and the system's file manager does it better.

| Marxy does | Marxy leaves to the file manager |
| --- | --- |
| find a file, open it, walk to its neighbours, look inside it without opening it | make folders, copy trees, fill in a disk |
| show what changed in it, and in the repository around it, as diffs you read | stage, commit, branch, push |
| rename it, move it on the same disk, put it in the trash, and undo each: reading is how you find out that a file is misnamed, in the wrong place or finished with | delete for good, move between disks, act on many files you have not opened |
| say where it is and hand it over: reveal, copy its path, open it elsewhere | weigh folders, back up places, sync, manage mounts |

The columns, the table and Places are finished as ways to reach a page. A new verb there has to pass the
question first.

## What machines write

Most of what Marxy opens is agent output, and the page is designed for that shape. It is not designed
around the author.

- **Shape, never authorship.** Marxy does not guess, label or score who wrote a file, and it calls no
  model. A person's report in the same shape gets the same page.
- **The shape has a page of its own.** Dense text full of paths, ids, commands, tables and findings is a
  report, and is read as one unless it says otherwise. It is not an essay in a serif face.
- **What it points at can be followed.** A path, a `path:line`, a commit in the text opens what it names,
  beside the page, when it is there. When it is not, the page says so.
- **What it says about itself can be asked for.** A transcript names its model, its times and its tokens.
  Metadata shows them; the page does not lead with them.
- **What changed is one key away.** Agents rewrite files while you read them, so a page that changed under
  you can show what changed.
- **A page with scripts can run,** sealed and offline, when you press Run on that file, and not before.

AI reaches Marxy through files, and that stays the whole of the interface. Much of this list is not built
yet: it is what 0.3 is for.

## Platforms

| Tier | Platforms | What it means |
| --- | --- | --- |
| 1 | Windows (x64), macOS (Apple silicon), Linux (x64) | built, tested and released together; a person runs the installed build on each before a release |
| Next | a build that runs in a browser, over files you hand it | proves the page needs no Tauri; everything after it builds on it |
| Then | iPad and iPhone, Android, ARM builds of Windows and Linux | when the shell works from granted folders |
| Asked about | a browser extension, the typesetter as a package | the browser build's page in a tab. It draws its own copy: setting type inside a live page breaks pages that update themselves |

Every platform is a `Shell` that says what it can do. A feature that needs the whole disk says so and is
absent where the shell cannot give it. So each new feature answers one question when it is designed: what
does it do when all it has is one folder the reader granted?

## Never

- An account, telemetry, crash reports, or a check for updates that phones home.
- A model called by Marxy, or a feature that needs one.
- Anything in a file that runs because the file was opened.
- A plugin API. `[[command]]` runs your own programs, and settings are a text file.
- A notes app, a knowledge base, an IDE. Source is there to fix what you are reading.
- Tiles of cards, stacked toolbars, panels that open by themselves.

## 0.2: the first release

A pre-release that installs, opens files and loses nothing on three platforms. It takes no new features.
What it cannot do is in [its notes](releases/0.2.0.md).

## 0.3: the best place to read what agents write

Three bets and nothing beside them. Each is finished when its test passes, not when its list is done.

1. **Reports read as reports.** Of the agent-written Markdown in this repository that is nothing more
   particular (a README, notes, a changelog), four files in five are read as reports, and none of the bundled
   literature is. Paths, `path:line` and commits in them open what
   they name. No paragraph is set worse than the engine would have wrapped it. A transcript shows its tool
   calls.
2. **Pages that run.** An HTML page with scripts runs offline in a sealed frame after one press, cannot
   reach the disk, the network or the app, and Lockdown turns all of it off.
3. **Big pages open at once.** A 1 MB Markdown file shows its first screen within a second and answers keys
   from then on.

Beside them, one piece of groundwork: a single set of tests that every shell passes, and a shell that says
what it can do.

## 0.4: the same page elsewhere

The browser build, then the iPad. A browser extension is decided then, with the browser build in hand.

## How things get decided

Inside these bounds, whoever is building decides, writes the decision down in
[decisions.md](decisions.md) and goes on. The owner is asked about four things only: a change to this page;
something that cannot be undone; money, names, accounts or a release; and two promises above in real
conflict. A question carries a default and what happens if nobody answers, and there are never more than
three open at once.
