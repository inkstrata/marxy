# Marxy

A desktop reader for the files on your machine, above all the ones a machine wrote for you: plans, reports,
reviews, transcripts, patches and logs. It sets them as pages worth reading, and it never changes a byte you
did not change.

![Marxy reading an upgrade plan: the page set in a column with a margin note, the folder it came from on the left](docs/images/reading-a-plan.png)

- **Read and Source.** Read shows a file as a page. Source is an editor over its exact bytes. One key
  switches, and your place is kept.
- **Set, not only rendered.** Marxy breaks lines over the whole paragraph, hyphenates, hangs punctuation and
  keeps a baseline grid. Dark and light looks meet fixed contrast floors, and you tune your own on the page you have open.
- **Nearly any file.** Markdown, text, code, data, logs, diffs, notebooks, mail, HTML, PDFs, archives,
  images, media, spreadsheets, Word documents, decks, SQLite. Each gets the page that suits it, or its bytes.
- **Work on what you read.** A cursor moves over sections, blocks, rows and entries; single keys copy,
  collect, fold and change them. Changes are staged, saved as one patch, and can be undone.
- **It follows the file.** When a program rewrites what you are reading, the page updates and holds your
  place, and the version it replaced is kept.
- **It stays here.** No account and no telemetry. Nothing is sent anywhere. A remote image loads only when
  you allow it. Marxy calls no AI model. One setting, Lockdown, opens no link, fetches nothing and starts no
  other program.

It is not a file manager, a notes app or an IDE. Where it stops, and what comes next, is in
[Where Marxy is going](docs/direction.md).

## Install a release

Releases are on the [releases page](https://github.com/inkstrata/marxy/releases). None of the builds is signed
by a certificate the system knows, so macOS and Windows ask once before the first launch.

- **macOS** 13 or later, on Apple silicon: the `.dmg`. macOS refuses it the first time: open System Settings,
  Privacy and Security, and choose Open Anyway, or run `xattr -dr com.apple.quarantine /Applications/Marxy.app`.
- **Windows** 10 or 11, 64-bit x64: the `-setup.exe`. SmartScreen stops it the first time: choose More info, then
  Run anyway.
- **Linux**, 64-bit x86, Ubuntu 22.04 or later and systems as new: the `.deb` for Debian, Ubuntu and their
  relatives, or the `.AppImage`.

Each release's notes, with the steps in full and the known limits, are in [docs/releases](docs/releases/).

## Build it

You need Node 24.2 or later, pnpm 11 and stable Rust, and on Windows the Visual Studio C++ build tools.

```bash
pnpm install
pnpm --filter @marxy/desktop exec vite --port 1420 --strictPort   # in a browser, over the demo files
pnpm --filter @marxy/desktop dev                                   # the desktop app
pnpm --filter @marxy/desktop bundle                                # an installer
```

## Find your way

| To | Read |
| --- | --- |
| use it | [Using Marxy](docs/using-marxy.md), [Keys](docs/keys.md), [File types](docs/file-kinds.md), [What it keeps on disk](docs/data-on-disk.md) |
| know what it is for | [Where Marxy is going](docs/direction.md), [What has been decided](docs/decisions.md) |
| understand the code | [Architecture](docs/architecture.md), [Design principles](docs/principles.md), [The desktop shell](docs/desktop-shell.md), [Themes, looks and type](docs/themes-and-type.md), [Big files](docs/big-files.md) |
| build and test it | [Development](docs/development.md), [Testing and checks](docs/testing.md) |
| change it | [Working on Marxy](docs/working.md); coding agents start with [AGENTS.md](AGENTS.md), and what runs on a schedule is in [scripts/auto](scripts/auto/README.md) |

The parts: [`packages/core`](packages/core/README.md) (bytes, parsing, kinds),
[`packages/typeset`](packages/typeset/README.md) (setting lines),
[`packages/theme`](packages/theme/README.md) (looks and settings),
[`packages/shell-api`](packages/shell-api/README.md) (what the system may be asked),
[`apps/desktop`](apps/desktop/README.md) (the app and its Rust shell),
[`scripts`](scripts/README.md) (checks and tools) and [`work`](work/README.md) (the tracker, and records of
how it was built).

## Licence

MIT, except the fonts in `fonts/` (SIL Open Font License 1.1). Third-party notices are in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
