# Spike: reading a repository's history without running what it names

Run `now-20261209-1153-b4`, 2026-12-09. Closes tracker row S18. Question from
`../2026-12-08-mods-next/README.md` section 8: can Marxy read the history of a repository it did not make without
running anything the repository names? No product code here; probes sit beside this file.

## Recommendation

**Use `git`, with an allow-list of three read commands and a hardened environment. Do not add a Rust reader now.**
Keep gix as the named fallback for the day History must work where no `git` exists, and for the Git kit's `status`,
which is the one command the evidence says `git` cannot make safe by overrides.

Why, in four lines:

1. `rev-list`, `log --format=<fixed placeholders>` and `cat-file blob|-p|--batch` ran nothing the repository names,
   even with no protection at all (Git for Windows 2.52.0, hostile repository, section 2). The overrides are a second
   layer, not the first.
2. What does run programs is a different set of commands and options (`log -p`, `cat-file --textconv|--filters`,
   `status`, `diff`, `checkout`, the `%G?` placeholders), and for the driver settings among them (`diff.<name>.textconv`,
   `filter.<name>.smudge|clean`) no `-c` override can be written ahead of time, because the repository chooses `<name>`.
   So safety comes from never running those, which a fixed argument list guarantees and a flag list cannot.
3. gix would add 96 crates (about 52 new to `Cargo.lock`, all permissive licences) and about 148,000 lines of Rust to
   cover the same three reads, which the probes show `git` already does in about 100 ms for 10,000 commits.
4. The cost of `git`: it must exist. On macOS without the command-line tools it does not (section 4). History then says
   so; it does not fall back silently.

## 1. What each command consults

Sources are the Git documentation for the version tested (2.52.0); a claim with no "tested" mark is from the docs.

| Command | Reads from config | Can run a program named by the repository? |
| --- | --- | --- |
| `git rev-list HEAD` | repository format, `core.repositoryFormatVersion`, `extensions.*`, `core.alternates` data paths, `replace` refs, `core.commitGraph`; the include chain | Tested: no, bare and hardened. |
| `git log --format=%H%x09%an%x09%at%x09%s` | the same, plus `log.*`, `i18n.logOutputEncoding`, mailmap files | Tested: no. Pager only starts on a terminal; Marxy pipes, so never (`core.pager`, `pager.<cmd>`: [git-config](https://git-scm.com/docs/git-config)). |
| `git log --format=%G?` (or any `%G*`) | `gpg.program`, `gpg.<format>.program` | **Yes, when a commit carries a signature.** Tested: git tried to spawn the named program (section 2). Never use `%G*`. [gpg config](https://raw.githubusercontent.com/git/git/v2.52.0/Documentation/config/gpg.adoc). |
| `git log -p`, `diff`, `cat-file --textconv` | `diff.<driver>.textconv`, `diff.external`, `.gitattributes` `diff=` | **Yes.** Tested: textconv fired; `diff.external` fired for `diff`. |
| `git cat-file --filters` | `filter.<driver>.smudge`, `.clean`, `.process` | **Yes.** Tested: smudge fired. [git-cat-file](https://git-scm.com/docs/git-cat-file) (it applies the configured filters). |
| `git cat-file blob <sha>`, `-p`, `--batch`, `--batch-check` | the object store only | Tested: no. These take an object id, not a path, so no attributes are consulted. |
| `git status` | `core.fsmonitor`, `.gitattributes` `filter=` (clean), hooks (`post-index-change`) | **Yes.** Tested: fsmonitor, clean filter and the hook fired. Outside this spike's three commands. |
| `git checkout`, `fetch`, `push` | hooks, filters, `core.sshCommand`, `credential.helper`, `core.askPass` | Yes (checkout tested: three hooks and a filter fired). Not needed; out of scope (no network, no writes). |

Config files themselves run nothing: `include.path` and `includeIf` only splice in more config
([git-config, Includes](https://git-scm.com/docs/git-config#_includes)). They matter because they can *set* a
program setting from outside the repository, which is why section 3 pins the config sources rather than trusting
them. Tested: `include.path` and an `includeIf gitdir:` both delivered a hostile `core.fsmonitor` to `status`.

## 2. The hostile repository, tested

`probe-hostile.sh` builds a repository whose `.git/config` names a marker-writing script for: `core.fsmonitor`,
`core.hooksPath` (four hooks), `core.pager`, `pager.log`, `diff.evil.textconv` (via `.gitattributes`),
`diff.external`, `filter.evil.smudge` and `.clean`, `core.sshCommand`, `credential.helper`, `gpg.program` with
`log.showSignature`, `core.editor`, `core.askPass`, `core.alternateRefsCommand`, `uploadpack.packObjectsHook`,
`include.path` and `includeIf`. It then runs each command and lists the markers that appeared. Full output:
`probe-hostile.out.txt`. Git for Windows 2.52.0, run from Git Bash.

Condensed (marker names that appeared; none = nothing ran):

| Command | bare | `-c` overrides only | `-c` + env (section 3) |
| --- | --- | --- | --- |
| `rev-list HEAD` | none | none | none |
| `log --format=%H%x09%an%x09%ad%x09%s` | none | none | none |
| `log --format=%H --no-ext-diff --no-textconv -- a.txt` | none | none | none |
| `cat-file blob <sha>`, `cat-file -p <sha>`, `cat-file --batch-check` | none | none | none |
| `log -p HEAD` | smudge, textconv | smudge, textconv | smudge, textconv |
| `cat-file --textconv HEAD:a.txt` | smudge, textconv | smudge, textconv | smudge, textconv |
| `cat-file --filters HEAD:a.txt` | smudge | smudge | smudge |
| `status` | clean, post-index-change hook | clean | clean |
| `diff HEAD~1` | clean, diff-external, smudge | clean, smudge | clean, smudge |
| `checkout -q HEAD` | clean, three hooks | clean | clean |

Two things to read off this table. The overrides did their job for the program settings they name (fsmonitor,
hooks, `diff.external` all went quiet), and they did nothing for the driver settings, as predicted: the three
read commands were safe before any override was added.

The second repository in the same script tests one setting at a time (`probe-hostile.out.txt`, second half):

| Setting | Command | Ran? |
| --- | --- | --- |
| `core.fsmonitor` | `rev-list`, `log --format=%H`, `cat-file -p` | no |
| `core.fsmonitor` | `status --porcelain` | **yes**; with `-c core.fsmonitor=false`: no |
| `include.path` / `includeIf` supplying `core.fsmonitor` | `status` | **yes**; with `-c core.fsmonitor=false`: no |
| `gpg.program` | `log --format=%G? <signed commit>` | **spawn attempted** (`cannot spawn <the named path>`); with `-c gpg.program=false`: not |
| `gpg.program` | `log --format=%H <signed commit>` | no |
| `core.pager`, `core.sshCommand` | `log -1`, `rev-list` (piped, no network) | no |

(In the first repository `fsmonitor` did not show on `status`, though it does in the second: the script's
marker path form differs between the two; the second repository's result is the clean one.)

## 3. Overrides and environment, and what each neutralises

Precedence: config files, then `GIT_CONFIG_COUNT/KEY_n/VALUE_n`, then `git -c`, which wins
([git-config, Environment](https://git-scm.com/docs/git-config#_environment)).

| Control | Effect | Tested here? |
| --- | --- | --- |
| `GIT_CONFIG_NOSYSTEM=1` | skips the system config (it can hold `include`s, a `credential.helper`, `core.fsmonitor`) | set in the runs; not observable separately here |
| `GIT_CONFIG_GLOBAL=NUL` (Windows) / `/dev/null` (macOS) | no per-user config. Rust starts `git.exe` directly, so on Windows use `NUL`; `/dev/null` is an MSYS path | `NUL` tested from PowerShell: `rev-list --count` and `log` ran, config origin lists only `.git/config` |
| `-c core.fsmonitor=false` | stops fsmonitor, including one delivered by `include` | tested (second repo) |
| `-c core.hooksPath=<empty dir or NUL>` | hooks never run by the read commands anyway; belt and braces | tested: quiet |
| `-c gpg.program=false`, `-c gpg.openpgp.program=false`, `-c gpg.ssh.program=false`, `-c gpg.x509.program=false` | stops `%G*` spawning; moot if `%G*` is never asked for | `gpg.program` tested |
| `-c core.sshCommand=`, `-c credential.helper=`, `-c core.askPass=` | only reached by network commands, which are never run | not reachable by the three commands |
| `--no-pager`, `GIT_PAGER=cat` | no pager | pager never started when piped |
| `--no-optional-locks` / `GIT_OPTIONAL_LOCKS=0` | no index refresh writes | docs ([git](https://git-scm.com/docs/git#Documentation/git.txt---no-optional-locks)); the three commands do not touch the index |
| `GIT_TERMINAL_PROMPT=0` | no credential prompt | docs |
| `--no-replace-objects` / `GIT_NO_REPLACE_OBJECTS=1` | history shown is the real one, not the repository's grafts | docs ([git](https://git-scm.com/docs/git)) |
| `safe.directory` | **do not override.** Git refuses a repository owned by someone else ("dubious ownership") and only honours `safe.directory` from protected scopes (system, global, `-c`), never the repository's own config ([safe.directory](https://raw.githubusercontent.com/git/git/v2.52.0/Documentation/config/safe.adoc)). `*` turns the check off. Treat that error as "cannot read this repository" | docs only: making a foreign-owned directory needs admin |
| `-c diff.<name>.textconv=`, `filter.<name>.*` | **cannot be written ahead of time**; the repository picks `<name>`. Enumerating `git config -z --list` and blanking each is possible but untested and racy | not relied on |

The invocations, as a fixed list (the argument vector is built by Marxy, the repository's text is only ever data):

```
git --no-pager --no-optional-locks --no-replace-objects \
    -c core.fsmonitor=false -c core.hooksPath=<empty> -c gpg.program=false -c core.pager=cat \
    -C <repo> rev-list <ref> [-- <path>]
... log --no-ext-diff --no-textconv --format=%H%x09%at%x09%an%x09%s%x00 <ref> [-- <path>]
... cat-file --batch            (stdin: <commit>:<path> lines; or `cat-file blob <sha>` for one)
env: GIT_CONFIG_NOSYSTEM=1  GIT_CONFIG_GLOBAL=NUL|/dev/null  GIT_TERMINAL_PROMPT=0
```

A check Marxy can keep: `probe-hostile.sh` re-run in CI against whatever `git` the runner has, failing if any marker
appears for the three read commands. That turns a new Git release's behaviour into a test failure.

Rules that carry the safety: no `-p`, `--patch`, `--textconv`, `--filters`, `diff`, `status`, `checkout`; no `%G*`;
object ids, not worktree paths, for `cat-file`; never pass `safe.directory`; no shell (argument vector, not a string).

## 4. macOS from documentation (not tested here)

`/usr/bin/git` is a shim: macOS ships wrappers in `/usr/bin` that map a tool to the copy inside the active developer
directory ([Apple TN2339](https://developer.apple.com/library/archive/technotes/tn2339/_index.html): "shims ... in
`/usr/bin`"). With no Xcode or Command Line Tools installed, running the shim opens the install dialog. Marxy must
never start it to find out. To detect without starting it:

1. Look in the places a real git lives, by file test, never by running anything: Homebrew `/opt/homebrew/bin/git`
   and `/usr/local/bin/git`; the Command Line Tools copy `/Library/Developer/CommandLineTools/usr/bin/git`; and
   `<developer dir>/usr/bin/git` where the developer dir is `$DEVELOPER_DIR` or the output of `xcode-select -p`
   (`--print-path` only prints the active directory; it does not open the installer, which `--install` does:
   `man xcode-select`; TN2339 documents `--print-path`).
2. `xcode-select -p` exits non-zero with a message when no developer directory is selected; treat that as "no git".
3. Run the found path directly, never `/usr/bin/git`, with the same fixed argument list. If none is found, History
   says "Git is not installed" and offers nothing that starts an installer.

Untested here; to verify on a Mac: with the tools absent, `xcode-select -p` must return without a dialog, and the
file tests must find nothing. Windows: look for `git.exe` on `PATH` and the Git for Windows default
(`C:\Program Files\Git\cmd\git.exe`) by file test; a `PATH` entry in the repository's own folder is not searched
(Windows searches the current directory first for some APIs, so always give `git` as an absolute path).

## 5. A Rust reader: gix (gitoxide)

| | `git` with overrides | gix `0.91.0` (`default-features = false`, `revision`, `sha1`) |
| --- | --- | --- |
| Runs repository-named programs | not for the three reads (tested) | not tested. Its filter, fsmonitor and command support sit behind features that are off here, by the feature list; [features](https://docs.rs/crate/gix/latest/features) |
| Needs an install | yes: Git for Windows, macOS tools | no |
| Crates added to the build | 0 | 96 in the tree, **about 52 not already in `Cargo.lock`** (`cargo tree`, `probe-gix-tree.txt`) |
| Source | none | about 148,000 lines of Rust in 41 `gix-*` crates, 9.6 MB on disk with tests; compiled size **not measured** (no build, as told) |
| Licences | n/a | all permissive: 71 `MIT OR Apache-2.0`, others MIT, Apache-2.0, Unlicense/MIT, Zlib, `(MIT OR Apache-2.0) AND Unicode-3.0`; none copyleft. `gate-licences.mjs` would pass them (all within its permissive set) |
| Allow-list | none | each of the ~52 names goes in `scripts/allowlists/dependencies.json` `cargo`, with a comment line each in `Cargo.toml` as the file does today |
| Network rule | none | `gix-transport`, `gix-protocol` and `gix-url` appear in the tree even without a transport feature; no HTTP client is added, but "the only network code is `remote.rs`" would need a sentence and a check |
| 10,000 commits | `rev-list` 97 ms, `log --format` 109 ms, `log -- a.txt` 121 ms, 2000 blobs through one `cat-file --batch` 78 ms (`probe-scale.out.txt`; Windows). 50 separate processes: 2.1 s (about 40 ms each: batch, never one process per blob) | **not measured**; needs a build of a throwaway crate, skipped as told |
| What it covers | everything the three reads need; later `status` is unsafe by overrides (section 1) | reads and walks; `status` exists behind a `status` feature (not evaluated); writing a commit and index is the unproven part |
| Long-run risk | a new Git release changing what a read command runs; mitigated by the CI probe | gix's pre-1.0 API churn; its own parsing of hostile packs and refs |

Where gix is better: where git is absent (macOS without tools, a stripped Windows), and as the base for the Git
kit's `status`, since git cannot make `status` safe by overrides. Where it is worse: it is the larger dependency by far
for work git does in 100 ms, and it means Marxy parses untrusted pack files itself, so a bug there is Marxy's bug,
not git's.

## 6. Follow-up

History (read-only: a file's commits after the copies Marxy kept, open as it was) can be built on section 3 as is.
Its row replaces S18 in the tracker. The Git kit (status, stage, commit) is a separate decision: it needs `status`,
which this spike found is unsafe by overrides on `git`; decide between gix's status and a guarded `git` (blank every
driver found by enumerating config) when that kit comes.

## What was not checked

- macOS at all (documentation only); Git for Windows only at 2.52.0.
- `safe.directory` and foreign-owned repositories (needs admin to set up).
- Compile size, binary size and timing of gix (no build).
- Repositories with a commit-graph, partial clones, worktrees, submodules, SHA-256 object format, and `.git` files
  (`gitdir:` redirections: git follows them; a hostile one can point `objects/info/alternates` at any readable path,
  which is read as data only).
- The first repository's `fsmonitor` marker on `status` (see section 2).

## Files

- `probe-hostile.sh`, `probe-hostile.out.txt`: the hostile repositories and what ran.
- `probe-scale.sh`, `probe-scale.out.txt`: 10,000-commit timings.
- `probe-gix-tree.txt`: the gix dependency tree and licences.
