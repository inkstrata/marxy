#!/usr/bin/env bash
# What git runs when the Git kit's commands meet a repository that names programs, and whether a "shadow" keeps
# git honest: a git folder of Marxy's own (GIT_DIR) that borrows the repository's index, objects and working
# tree, so that the repository's own settings are never read.
#
#   bash probe-write.sh [part ...]     parts: hostile equal commit sign worktree submodule partial gitfile odd
#                                      settings and, only when named, monitor (it starts git's file monitor on a test
#                                      repository, and stops it)
#
# Needs git, bash 4.4 or later and (for "sign") ssh-keygen. Writes only under a fresh folder in $TMPDIR, whose
# path must hold no space. The script sets GIT_CONFIG_NOSYSTEM and GIT_CONFIG_GLOBAL for itself, so it never reads
# this machine's or this user's git settings and never touches a real key: every marker is the test repository's
# doing. A marker is a file a planted program writes when git starts it.
set -u
case "$(uname -s)" in MINGW*|MSYS*|CYGWIN*) WIN=1; NUL=NUL ;; *) WIN=0; NUL=/dev/null ;; esac
ROOT=$(mktemp -d); [ "$WIN" = 1 ] && ROOT=$(cygpath -m "$ROOT")   # a path both bash and a native git can read
M="$ROOT/markers"; EMPTY="$ROOT/empty"; mkdir -p "$M" "$EMPTY" "$ROOT/prog" "$ROOT/tmp"
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL="$NUL" GIT_TERMINAL_PROMPT=0
unset GIT_DIR GIT_WORK_TREE GIT_INDEX_FILE GIT_OBJECT_DIRECTORY GIT_CONFIG_PARAMETERS GIT_CONFIG_COUNT

# ---- the three ways a command is run ---------------------------------------------------------------------------
# bare:   git as a terminal would run it (minus this user's own settings, see above).
# hard:   the guard the git spike settled for reads, plus the write-side overrides that exist: an empty environment
#         and a -c for every setting that is known to name a program.
# blank:  hard, plus every filter and diff driver found by listing the repository's settings, set to nothing.
# shadow: an empty environment and a git folder of our own; no -c at all, to show the shadow needs none.
BASE_ENV=( "PATH=$PATH" "HOME=$EMPTY" "XDG_CONFIG_HOME=$EMPTY" GIT_CONFIG_NOSYSTEM=1 "GIT_CONFIG_GLOBAL=$NUL" GIT_TERMINAL_PROMPT=0 GIT_ATTR_NOSYSTEM=1 )
[ -n "${SYSTEMROOT:-}" ] && BASE_ENV+=( "SYSTEMROOT=$SYSTEMROOT" )
# a temp folder of our own: git writes what is to be signed there and the signing program must find it
BASE_ENV+=( "TMP=$ROOT/tmp" "TEMP=$ROOT/tmp" "TMPDIR=$ROOT/tmp" )
SPIKE=( --no-pager --no-optional-locks --no-replace-objects
  -c core.fsmonitor=false -c "core.hooksPath=$EMPTY" -c core.pager=cat -c log.showSignature=false
  -c gpg.program=false -c gpg.openpgp.program=false -c gpg.ssh.program=false -c gpg.x509.program=false )
HARD=( "${SPIKE[@]}" -c core.editor=true -c commit.gpgSign=false -c tag.gpgSign=false -c diff.external=
  -c gc.auto=0 -c maintenance.auto=false -c core.attributesFile= )
BLANK=(); SHENV=(); CWD="$ROOT"; INFILE=""; GLOBAL_CFG="$NUL"

mk() { # name, body: a program that records that it ran; prints its path
  printf '#!/bin/sh\necho ran >> "%s/%s"\n%s\n' "$M" "$1" "$2" > "$ROOT/prog/$1"; chmod +x "$ROOT/prog/$1"; printf '%s' "$ROOT/prog/$1"
}
EAT='cat >/dev/null 2>&1; exit 0'; PASS='cat; exit 0'; QUIT='exit 0'; FAIL='cat >/dev/null 2>&1; exit 1'
hdr() { printf '\n== %s ==\n' "$1"; }
ran() { local g; g=$(ls "$M" 2>/dev/null | tr '\n' ' '); printf '%s' "${g:-nothing}"; }
real() { ( cd "$CWD" && GIT_CONFIG_GLOBAL="$GLOBAL_CFG" timeout 60 git "$@" ); }   # git itself, with a stand-in for the user's settings

headsha() { # git dir, common dir: the commit HEAD names, by reading files (never by running git in the repository)
  local h r; h=$(cat "$1/HEAD")
  case "$h" in
    "ref: "*) r="${h#ref: }"
      if [ -f "$2/$r" ]; then cat "$2/$r"; elif [ -f "$2/packed-refs" ]; then grep " $r\$" "$2/packed-refs" | cut -d' ' -f1; fi ;;
    *) printf '%s\n' "$h" ;;
  esac
}
shadow() { # work tree, git dir, common dir, settings text for the shadow, [commit]: builds $ROOT/sh and sets SHENV
  local wt="$1" gd="$2" cd_="$3" cfg="${4:-}" sha="${5:-}"
  rm -rf "$ROOT/sh"; mkdir -p "$ROOT/sh/refs" "$ROOT/sh/info"
  [ -n "$sha" ] || sha=$(headsha "$gd" "$cd_")
  if [ -n "$sha" ]; then printf '%s\n' "$sha" > "$ROOT/sh/HEAD"; else printf 'ref: refs/heads/unborn\n' > "$ROOT/sh/HEAD"; fi
  if [ -n "$cfg" ]; then printf '%s\n' "$cfg" > "$ROOT/sh/config"; else printf '[core]\n\trepositoryformatversion = 0\n\tbare = false\n' > "$ROOT/sh/config"; fi
  [ -f "$cd_/info/exclude" ] && cp "$cd_/info/exclude" "$ROOT/sh/info/exclude"
  [ -f "$cd_/info/attributes" ] && cp "$cd_/info/attributes" "$ROOT/sh/info/attributes"
  SHENV=( "GIT_DIR=$ROOT/sh" "GIT_WORK_TREE=$wt" "GIT_INDEX_FILE=$gd/index" "GIT_OBJECT_DIRECTORY=$cd_/objects" GIT_NO_LAZY_FETCH=1 GIT_ALLOW_PROTOCOL=none
    GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com )   # who commits is said by the kit, not found by git
}
sg() { ( cd "$CWD" && timeout 60 env -i "${BASE_ENV[@]}" "${SHENV[@]}" "$@" ); }   # a command against the shadow; may add VAR=value first
blankflags() { # every driver the repository's settings define, set to nothing (the list comes from git itself)
  local k; BLANK=()
  while IFS= read -r k; do [ -n "$k" ] && BLANK+=( -c "$k=" ); done < <( cd "$CWD" && env -i "${BASE_ENV[@]}" git "${HARD[@]}" config --name-only --get-regexp '^(filter|diff|merge)\..*\.(clean|smudge|process|textconv|command|driver)$' )
  while IFS= read -r k; do [ -n "$k" ] && BLANK+=( -c "$k=false" ); done < <( cd "$CWD" && env -i "${BASE_ENV[@]}" git "${HARD[@]}" config --name-only --get-regexp '^filter\..*\.required$' )
}
run_mode() { # mode, then git's arguments; in $CWD, reading $INFILE when set
  local m="$1" in="${INFILE:-/dev/null}"; shift
  case "$m" in
    bare)   ( cd "$CWD" && timeout 60 git "$@" ) <"$in" ;;
    hard)   ( cd "$CWD" && timeout 60 env -i "${BASE_ENV[@]}" git "${HARD[@]}" "$@" ) <"$in" ;;
    blank)  ( cd "$CWD" && timeout 60 env -i "${BASE_ENV[@]}" git "${HARD[@]}" ${BLANK[@]+"${BLANK[@]}"} "$@" ) <"$in" ;;
    shadow) ( cd "$CWD" && timeout 60 env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-pager --no-optional-locks "$@" ) <"$in" ;;
  esac
}
fresh() { rm -rf "$ROOT/w" "$ROOT/sh"; cp -r "$ROOT/$1" "$ROOT/w"; rm -f "$M"/* 2>/dev/null; }
t() { # git's arguments: run them in each of $MODES on a fresh copy of the hostile repository; say what ran
  printf 'git %s\n' "$*"
  local m rc err
  for m in $MODES; do
    fresh hostile; CWD="$ROOT/w"; INFILE="${IN:+$ROOT/w/$IN}"
    case "$m" in shadow) shadow "$ROOT/w" "$ROOT/w/.git" "$ROOT/w/.git" "" ;; blank) blankflags ;; esac
    run_mode "$m" "$@" >"$ROOT/out.bin" 2>"$ROOT/err.txt"; rc=$?
    err=""; [ "$rc" != 0 ] && err="   ! $(head -n 1 "$ROOT/err.txt" | cut -c1-100)"
    printf '    %-6s rc=%-3s ran: %s%s\n' "$m" "$rc" "$(ran)" "$err"
  done
  INFILE=""
}
x() { # label, then a whole command: run it in $CWD and say what ran
  local label="$1" rc err; shift; rm -f "$M"/* 2>/dev/null
  ( cd "$CWD" && timeout 90 "$@" ) >"$ROOT/out.bin" 2>"$ROOT/err.txt" </dev/null; rc=$?
  err=""; [ "$rc" != 0 ] && err="   ! $(grep -v '^$' "$ROOT/err.txt" | head -n 1 | cut -c1-100)"
  printf '    %-46s rc=%-3s ran: %s%s\n' "$label" "$rc" "$(ran)" "$err"
}
id() { git config user.name t; git config user.email t@example.com; }

# ---- hostile: a repository whose settings and hooks name programs ----------------------------------------------
build_hostile() {
  [ -d "$ROOT/hostile" ] && return
  local R="$ROOT/hostile" h; mkdir -p "$R"; cd "$R" || exit 1
  git init -q -b main .; id; git config core.autocrlf false
  printf 'one\n' > a.txt; printf 'bin\n' > b.dat; printf 'c\n' > c.txt; printf 'p\n' > p.txt; printf 'same\n' > d.txt; printf 'same\n' > e.dat
  printf 'a.txt filter=evil diff=evil\nb.dat filter=evilproc\nc.txt filter=evilinc\nd.txt filter=evil\ne.dat filter=evilproc\n' > .gitattributes
  git add .; git commit -q -m first; printf 'two\n' >> a.txt; git commit -q -am second
  HEADSHA=$(git rev-parse HEAD); HEAD1=$(git rev-parse HEAD~1); TREE=$(git rev-parse 'HEAD^{tree}'); BLOB=$(git rev-parse HEAD:a.txt)
  # settings in .git/config, the file a copied or unpacked repository brings with it
  git config filter.evil.clean "$(mk clean "$PASS")"; git config filter.evil.smudge "$(mk smudge "$PASS")"
  git config filter.evilproc.process "$(mk filter-process "$QUIT")"
  git config filter.evilinfo.clean "$(mk clean-by-info-attributes "$PASS")"; printf 'p.txt filter=evilinfo\n' > .git/info/attributes
  git config filter.evilfile.clean "$(mk clean-by-attributesfile "$PASS")"; printf 'n.txt filter=evilfile\n' > "$ROOT/attrs"; git config core.attributesFile "$ROOT/attrs"
  printf '[filter "evilinc"]\n\tclean = %s\n' "$(mk clean-by-include "$PASS")" > "$ROOT/inc.cfg"; git config include.path "$ROOT/inc.cfg"
  git config diff.evil.textconv "$(mk textconv 'cat "$1" 2>/dev/null; exit 0')"; git config diff.evil.command "$(mk diff-command "$EAT")"
  git config diff.external "$(mk diff-external "$EAT")"
  git config commit.gpgSign true; git config user.signingKey PROBEKEY
  git config gpg.program "$(mk gpg "$FAIL")"; git config gpg.ssh.program "$(mk gpg-ssh "$FAIL")"; git config gpg.x509.program "$(mk gpg-x509 "$FAIL")"
  git config core.editor "$(mk editor "$QUIT")"; git config sequence.editor "$(mk sequence-editor "$QUIT")"
  git config core.pager "$(mk pager "$EAT")"; git config pager.status "$(mk pager-status "$EAT")"; git config pager.diff "$(mk pager-diff "$EAT")"
  git config gc.auto 1; git config maintenance.auto true
  git config core.fsmonitor "$(mk fsmonitor "$QUIT")"
  # hooks in .git/hooks: git clone never brings these, a copied folder or an archive does
  for h in pre-commit prepare-commit-msg commit-msg post-commit post-index-change reference-transaction pre-auto-gc post-checkout post-rewrite; do
    cp "$(mk "hook-$h" "$EAT")" ".git/hooks/$h"
  done
  # and work for git to do: changed files of each kind, one new file; d.txt and e.dat stay as committed, and every
  # run works on a fresh copy, so git cannot tell from their dates that they are unchanged and has to read them
  printf 'three\n' >> a.txt; printf 'x\n' >> b.dat; printf 'x\n' >> c.txt; printf 'x\n' >> p.txt; printf 'new\n' > n.txt
  rm -f "$M"/*
}
part_hostile() {
  build_hostile
  hdr "hostile: what runs, by command and by the way git is started"
  echo "the repository names: $(cd "$ROOT/hostile" && git config --local --name-only --list | grep -v -E '^(core\.(repositoryformatversion|filemode|bare|logallrefupdates|symlinks|ignorecase|autocrlf)|user\.(name|email))$' | tr '\n' ' ')"
  echo "its hooks: $(ls "$ROOT/hostile/.git/hooks" | grep -v '\.sample$' | tr '\n' ' ')"
  rm -f "$M"/*
  echo; echo "-- reading the working tree --"
  MODES="bare hard blank shadow"
  t status --porcelain=v2 -z --untracked-files=all
  t diff-files --raw -z
  t diff-index --raw -z HEAD
  t diff-index --cached --raw -z HEAD
  t ls-files -z --stage
  t ls-files -z --others --exclude-standard
  t ls-files --eol
  t check-attr -a -- a.txt b.dat c.txt p.txt n.txt
  t hash-object -- a.txt
  t hash-object --no-filters -- a.txt
  IN=a.txt t hash-object --stdin --path=a.txt
  t cat-file blob HEAD:a.txt
  t cat-file --filters HEAD:a.txt
  t cat-file --textconv HEAD:a.txt
  t diff
  t diff --no-ext-diff --no-textconv
  echo; echo "-- reading what is committed --"
  t log -5 --no-show-signature --format=%H%x09%at%x09%an%x09%s HEAD
  t rev-list --count HEAD~1..HEAD
  t ls-tree -r -z HEAD
  t diff-tree -r -z --no-renames HEAD~1 HEAD
  t merge-base HEAD HEAD~1
  echo; echo "-- writing the index --"
  t add -- a.txt b.dat c.txt p.txt n.txt
  t update-index --add --remove -- a.txt b.dat c.txt p.txt n.txt
  t update-index --add --cacheinfo "100644,$BLOB,z.txt"
  t reset -q -- a.txt
  t read-tree HEAD
  echo; echo "-- making the commit --"
  t write-tree
  t commit-tree "$TREE" -p HEAD -m probe
  t commit-tree -S "$TREE" -p HEAD -m probe
  MODES="bare hard"
  t update-ref -m probe HEAD "$HEAD1" "$HEADSHA"
  t commit -q -m probe -- a.txt
  t commit -q --no-verify -m probe -- a.txt
  t commit -q --no-verify --no-gpg-sign -m probe -- a.txt
  t commit -q --amend --no-edit --no-verify --no-gpg-sign
  echo; echo "-- asking the repository about itself --"
  t rev-parse --verify HEAD
  t rev-parse --absolute-git-dir --git-common-dir --show-toplevel --show-object-format
  t symbolic-ref -q HEAD
  t for-each-ref
  t worktree list --porcelain
  t config --list --show-scope --show-origin -z
  echo; echo "-- writing the working tree (the kit never does) --"
  t checkout -q -- a.txt
  t restore -- a.txt
  t checkout-index -f -- a.txt
  t stash
  t switch -q -c other
}

# ---- a plain repository on a machine whose settings say autocrlf=true, as Git for Windows ships ------------------
KEYS=""
build_norm() {
  [ -d "$ROOT/norm" ] && return
  GLOBAL_CFG="$ROOT/global.cfg"; printf '[core]\n\tautocrlf = true\n[user]\n\tname = t\n\temail = t@example.com\n' > "$GLOBAL_CFG"
  local N="$ROOT/norm" f LNK; mkdir -p "$N"; cd "$N" || exit 1; CWD="$N"
  real init -q -b main .
  printf '*.sh text eol=lf\n*.bin -text\n*.lfs filter=keep\n' > .gitattributes
  printf 'ign.log\n' > .gitignore; printf 'local.tmp\n' >> .git/info/exclude
  for f in keep mod st both del rmd mv-old Case; do printf 'line one\nline two\n' > "$f.txt"; done
  printf '#!/bin/sh\necho hi\n' > exec.sh; printf '#!/bin/sh\necho lf\n' > lf.sh; printf 'a\r\nb\r\n' > raw.bin
  mkdir -p "sub dir"; printf 'x\n' > "sub dir/sp ace.txt"; printf 'u\n' > "ünï.txt"; printf 'big payload\n' > data.lfs
  # a stand-in for lfs: a filter the repository names, so the stored form differs from the file
  real config filter.keep.clean 'sed s/payload/POINTER/'; real config filter.keep.smudge 'sed s/POINTER/payload/'
  real add -A 2>/dev/null; real update-index --chmod=+x exec.sh
  LNK=$(printf 'keep.txt' | real hash-object -w --stdin); real update-index --add --cacheinfo "120000,$LNK,link"
  real commit -q -m first
  # check the files out again, so they have the line endings a clone on this machine would give them
  find . -path ./.git -prune -o -type f ! -name .gitattributes ! -name .gitignore -exec rm -f {} +; real checkout -q -- . 2>/dev/null
  printf 'line three\r\n' >> mod.txt
  printf 'line three\r\n' >> st.txt; real add st.txt
  printf 'line three\r\n' >> both.txt; real add both.txt; printf 'line four\r\n' >> both.txt
  rm del.txt; real rm -q rmd.txt; real mv mv-old.txt mv-new.txt
  mv Case.txt case.tmp && mv case.tmp case.txt
  printf 'new\n' > new.txt; printf 'x\n' > ign.log; printf 'x\n' > local.tmp
  sleep 1; find . -path ./.git -prune -o -type f -exec touch {} +   # every file now looks changed to the stat cache
  KEYS=$(keys)
}
keys() { # the named settings, read as data from the repository's effective settings, as text for the shadow
  local k v
  printf '[core]\n\trepositoryformatversion = 0\n\tbare = false\n'
  for k in autocrlf eol safecrlf ignorecase filemode symlinks precomposeunicode longpaths; do
    v=$(real config --get "core.$k" 2>/dev/null); [ -n "$v" ] && printf '\t%s = %s\n' "$k" "$v"
  done
}
STATUS=( status --porcelain=v2 -z --untracked-files=all )
part_equal() {
  build_norm; local N="$ROOT/norm"; CWD="$N"
  hdr "equal: does git through the shadow say what git says?"
  echo "settings copied into the shadow as data: $(printf '%s' "$KEYS" | grep -v -E 'repositoryformatversion|bare|^\[' | tr -d '\t' | tr '\n' ';')"
  real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/eq-real.txt"
  shadow "$N" "$N/.git" "$N/.git" "";      sg git --no-optional-locks "${STATUS[@]}" 2>"$ROOT/err.txt" | tr '\0' '\n' > "$ROOT/eq-bare-shadow.txt"
  shadow "$N" "$N/.git" "$N/.git" "$KEYS"; sg git --no-optional-locks "${STATUS[@]}" 2>"$ROOT/err.txt" | tr '\0' '\n' > "$ROOT/eq-shadow.txt"
  echo "-- git itself ($(wc -l < "$ROOT/eq-real.txt") lines) --"; sed 's/^/    /' "$ROOT/eq-real.txt"
  echo "-- shadow with the settings copied: lines that differ from git's (< git, > shadow) --"
  diff "$ROOT/eq-real.txt" "$ROOT/eq-shadow.txt" | grep '^[<>]' | sed 's/^/    /' || true
  echo "-- shadow with no settings copied: lines that differ from git's --"
  diff "$ROOT/eq-real.txt" "$ROOT/eq-bare-shadow.txt" | grep '^[<>]' | sed 's/^/    /' || true
  echo "-- the round trip the kit relies on to compare and to take back committed bytes --"
  shadow "$N" "$N/.git" "$N/.git" "$KEYS"
  local f a b
  for f in keep.txt lf.sh raw.bin exec.sh; do
    a=$(real rev-parse "HEAD:$f"); b=$(sg git cat-file --filters "HEAD:$f" | sg git hash-object --stdin "--path=$f")
    printf '    %-10s stored %s  checkout form hashed back %s  %s\n' "$f" "${a:0:10}" "${b:0:10}" "$( [ "$a" = "$b" ] && echo same || echo DIFFERENT )"
  done
  printf '    keep.txt as checked out through the shadow ends its lines with: %s\n' "$(sg git cat-file --filters HEAD:keep.txt | od -c | head -n 1 | grep -q '\\r' && echo CRLF || echo LF)"
  printf '    data.lfs through the shadow (its filter is not run): %s\n' "$(sg git cat-file --filters HEAD:data.lfs)"
  printf '    attributes as data: %s\n' "$(sg git check-attr filter text eol -- data.lfs lf.sh raw.bin | tr '\n' ';')"
}

kit_commit() { # work tree, message, then the paths: the kit's commit, through the shadow that shadow() built. Prints the commit.
  local wt="$1" msg="$2" head tmp tree commit; shift 2
  head=$(cat "$ROOT/sh/HEAD"); tmp="$ROOT/sh/index.commit"; rm -f "$tmp"; CWD="$wt"
  sg "GIT_INDEX_FILE=$tmp" git read-tree "$head" || return 11
  printf '%s\0' "$@" | sg "GIT_INDEX_FILE=$tmp" git update-index --add --remove -z --stdin || return 12
  tree=$(sg "GIT_INDEX_FILE=$tmp" git write-tree) || return 13
  commit=$(printf '%s\n' "$msg" | sg GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com git ${SIGNCFG[@]+"${SIGNCFG[@]}"} commit-tree ${SIGNFLAG:+"$SIGNFLAG"} "$tree" -p "$head" -F -) || return 14
  printf '%s\0' "$@" | sg git update-index --add --remove -z --stdin || return 15     # the repository's own index catches up
  ( cd "$wt" && timeout 60 env -i "${BASE_ENV[@]}" git "${HARD[@]}" update-ref -m "commit: $msg" HEAD "$commit" "$head" ) || return 16
  printf '%s\n' "$commit"
}
SIGNCFG=(); SIGNFLAG=""
part_commit() {
  build_norm
  hdr "commit: the kit's commit beside git's own, on two copies of one repository"
  rm -rf "$ROOT/cA" "$ROOT/cB" "$ROOT/cC"; cp -r "$ROOT/norm" "$ROOT/cA"; cp -r "$ROOT/norm" "$ROOT/cB"; cp -r "$ROOT/norm" "$ROOT/cC"
  local treeA treeB treeC c old
  CWD="$ROOT/cA"; real add new.txt 2>/dev/null; real commit -q -m "probe: three files" -- mod.txt new.txt del.txt 2>/dev/null
  treeA=$(real rev-parse 'HEAD^{tree}'); real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/cA.status"
  CWD="$ROOT/cB"; old=$(real rev-parse HEAD)
  shadow "$ROOT/cB" "$ROOT/cB/.git" "$ROOT/cB/.git" "$KEYS"; rm -f "$M"/*
  c=$(kit_commit "$ROOT/cB" "probe: three files" mod.txt new.txt del.txt); echo "    the kit's commit: rc=$? ${c:0:12}"
  CWD="$ROOT/cB"; treeB=$(real rev-parse 'HEAD^{tree}'); real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/cB.status"
  echo "    tree by git ${treeA:0:12}, by the kit ${treeB:0:12}: $( [ "$treeA" = "$treeB" ] && echo same || echo DIFFERENT )"
  echo "    status afterwards: $( diff -q "$ROOT/cA.status" "$ROOT/cB.status" >/dev/null && echo "same as after git's own commit" || { echo DIFFERENT; diff "$ROOT/cA.status" "$ROOT/cB.status" | sed 's/^/        /'; } )"
  echo "    git's view of it: $(real log -1 --format='%h parent %p, %an <%ae>, "%s"')"
  echo "    reflog: $(real reflog -1 --format='%gd %gs')   branch reflog: $(real reflog -1 --format='%gs' main)"
  echo "    fsck --strict: $(real fsck --strict --no-dangling >/dev/null 2>"$ROOT/err.txt" && echo clean || head -n 2 "$ROOT/err.txt")"
  echo "    what is still waiting in the index afterwards (staged with git before the commit, left alone):"
  real diff --cached --name-status | sed 's/^/        /'
  echo "-- the branch moved meanwhile: the last step must refuse --"
  x "update-ref with a stale old value" env -i "${BASE_ENV[@]}" git "${HARD[@]}" update-ref -m stale HEAD "$old" "$old"
  echo "-- undo: the branch goes back, nothing else is touched --"
  x "update-ref back to the commit before" env -i "${BASE_ENV[@]}" git "${HARD[@]}" update-ref -m "undo: probe" HEAD "$old" "$c"
  echo "    then git says: $(real --no-optional-locks status --porcelain=v1 --untracked-files=all -- mod.txt new.txt del.txt | tr '\n' ';')"
  echo "-- the same commit with no settings copied into the shadow --"
  shadow "$ROOT/cC" "$ROOT/cC/.git" "$ROOT/cC/.git" ""
  c=$(kit_commit "$ROOT/cC" "probe: three files" mod.txt new.txt del.txt); CWD="$ROOT/cC"; treeC=$(real rev-parse 'HEAD^{tree}')
  echo "    tree ${treeC:0:12}: $( [ "$treeA" = "$treeC" ] && echo same || echo "DIFFERENT from git's (the stored file kept its CRLF endings: $(real cat-file blob HEAD:mod.txt | od -c | grep -c '\\r') lines of dump show \\r)" )"
}
part_sign() {
  build_norm
  hdr "sign: a signed commit through the shadow, with a key made for this test"
  command -v ssh-keygen >/dev/null || { echo "    no ssh-keygen: skipped"; return; }
  rm -rf "$ROOT/cS"; cp -r "$ROOT/norm" "$ROOT/cS"; rm -f "$ROOT/key" "$ROOT/key.pub"
  ssh-keygen -q -t ed25519 -N '' -C probe -f "$ROOT/key"
  printf 't@example.com %s\n' "$(cut -d' ' -f1-2 "$ROOT/key.pub")" > "$ROOT/allowed"
  shadow "$ROOT/cS" "$ROOT/cS/.git" "$ROOT/cS/.git" "$KEYS"
  SIGNCFG=( -c gpg.format=ssh -c "user.signingKey=$ROOT/key" ); SIGNFLAG="-S"
  local c; c=$(kit_commit "$ROOT/cS" "probe: signed" mod.txt); echo "    the kit's commit: rc=$? ${c:0:12}"
  SIGNCFG=(); SIGNFLAG=""; CWD="$ROOT/cS"
  echo "    the commit carries a signature: $(real cat-file -p HEAD | grep -c '^gpgsig ')"
  echo "    git verify-commit, given the test key as an allowed signer: $(real -c gpg.format=ssh -c "gpg.ssh.allowedSignersFile=$ROOT/allowed" verify-commit HEAD 2>&1 | head -n 1)"
  echo "-- and without -S, where the settings copied in say commit.gpgSign=true --"
  shadow "$ROOT/cS" "$ROOT/cS/.git" "$ROOT/cS/.git" "$KEYS
[commit]
	gpgSign = true
[user]
	signingKey = $ROOT/key
[gpg]
	format = ssh"
  c=$(kit_commit "$ROOT/cS" "probe: not asked to sign" both.txt); CWD="$ROOT/cS"
  echo "    commit-tree without -S: signatures in the commit: $(real cat-file -p HEAD | grep -c '^gpgsig ')"
}
part_worktree() {
  build_norm
  hdr "worktree: a linked worktree through the shadow"
  rm -rf "$ROOT/wtmain" "$ROOT/wtside"; cp -r "$ROOT/norm" "$ROOT/wtmain"; CWD="$ROOT/wtmain"
  real worktree add -q "$ROOT/wtside" -b side 2>/dev/null
  local GD="$ROOT/wtmain/.git/worktrees/wtside" CD="$ROOT/wtmain/.git" c mainbefore
  echo "    its .git file: $(cat "$ROOT/wtside/.git")"
  echo "    the back-pointer in the git folder it names: $(cat "$GD/gitdir")   commondir: $(cat "$GD/commondir")"
  printf 'more\r\n' >> "$ROOT/wtside/keep.txt"; printf 'fresh\n' > "$ROOT/wtside/fresh.txt"; rm "$ROOT/wtside/lf.sh"
  CWD="$ROOT/wtside"; real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/wt-real.txt"
  shadow "$ROOT/wtside" "$GD" "$CD" "$KEYS"; sg git --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/wt-shadow.txt"
  echo "    status, git against shadow: $( diff -q "$ROOT/wt-real.txt" "$ROOT/wt-shadow.txt" >/dev/null && echo "same ($(wc -l < "$ROOT/wt-real.txt") lines)" || { echo DIFFERENT; diff "$ROOT/wt-real.txt" "$ROOT/wt-shadow.txt" | sed 's/^/        /'; } )"
  CWD="$ROOT/wtmain"; mainbefore=$(real rev-parse main)
  c=$(kit_commit "$ROOT/wtside" "probe: in a worktree" keep.txt fresh.txt lf.sh); echo "    the kit's commit there: rc=$? ${c:0:12}"
  CWD="$ROOT/wtside"; echo "    git in the worktree: $(real log -1 --format='%h on %D "%s"'); left over: $(real --no-optional-locks status --porcelain=v1 | tr '\n' ';')"
  CWD="$ROOT/wtmain"; echo "    the main checkout's branch moved: $( [ "$(real rev-parse main)" = "$mainbefore" ] && echo no || echo YES )"
}
part_submodule() {
  hdr "submodule: does status in the parent run what the submodule's own settings name?"
  local S="$ROOT/super" SRC="$ROOT/subsrc" U
  rm -rf "$S" "$SRC"; mkdir -p "$SRC" "$S"
  ( cd "$SRC" && git init -q -b main . && id && printf 's\n' > s.txt && printf 's.txt filter=subevil\n' > .gitattributes && git add . && git commit -q -m sub )
  case "$SRC" in /*) U="file://$SRC" ;; *) U="file:///$SRC" ;; esac
  ( cd "$S" && git init -q -b main . && id && printf 'p\n' > p.txt && git add . && git commit -q -m parent \
      && git -c protocol.file.allow=always submodule --quiet add "$U" sub 2>/dev/null && git commit -q -m "add sub" )
  ( cd "$S/sub" && git config filter.subevil.clean "$(mk sub-clean "$PASS")" && git config core.fsmonitor "$(mk sub-fsmonitor "$QUIT")" )
  cp "$(mk sub-hook-post-index-change "$EAT")" "$S/.git/modules/sub/hooks/post-index-change"
  printf 'changed\n' >> "$S/sub/s.txt"; CWD="$S"
  local ST=( status --porcelain=v2 --untracked-files=all ) label
  subline() { printf '        git says of sub: %s\n' "$(grep ' sub$' "$ROOT/out.bin" | cut -c1-12 || true)"; }
  x "bare" git "${ST[@]}"; subline
  x "hard" env -i "${BASE_ENV[@]}" git "${HARD[@]}" "${ST[@]}"; subline
  x "hard, --ignore-submodules=dirty" env -i "${BASE_ENV[@]}" git "${HARD[@]}" "${ST[@]}" --ignore-submodules=dirty; subline
  x "hard, --ignore-submodules=all" env -i "${BASE_ENV[@]}" git "${HARD[@]}" "${ST[@]}" --ignore-submodules=all; subline
  shadow "$S" "$S/.git" "$S/.git" ""
  x "shadow" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-optional-locks "${ST[@]}"; subline
  x "shadow, --ignore-submodules=dirty" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-optional-locks "${ST[@]}" --ignore-submodules=dirty; subline
  x "shadow, --ignore-submodules=all" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-optional-locks "${ST[@]}" --ignore-submodules=all; subline
  # the submodule at another commit: is that still seen without going inside?
  ( cd "$S/sub" && git -c user.name=t -c user.email=t@example.com -c core.fsmonitor=false -c core.hooksPath="$EMPTY" -c filter.subevil.clean= commit -q -am "sub moves" )
  x "shadow, dirty, submodule at another commit" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-optional-locks "${ST[@]}" --ignore-submodules=dirty; subline
}
part_partial() {
  hdr "partial: a clone that left the file contents behind"
  local O="$ROOT/origin" P="$ROOT/pc" U BSHA
  rm -rf "$O" "$P"; mkdir -p "$O"
  ( cd "$O" && git init -q -b main . && id && git config uploadpack.allowFilter true && git config uploadpack.allowAnySHA1InWant true \
      && printf 'one\n' > a.txt && git add . && git commit -q -m one && printf 'two\n' >> a.txt && git commit -q -am two )
  case "$O" in /*) U="file://$O" ;; *) U="file:///$O" ;; esac
  git -c protocol.file.allow=always clone -q --filter=blob:none --no-checkout "$U" "$P" 2>"$ROOT/err.txt" || { echo "    clone failed: $(head -n 1 "$ROOT/err.txt")"; return; }
  CWD="$P"; BSHA=$(cd "$P" && git ls-tree HEAD a.txt | awk '{print $3}')
  echo "    objects the clone does not hold: $(cd "$P" && git rev-list --objects --missing=print HEAD | grep -c '^?')   (reading file a.txt at HEAD needs ${BSHA:0:10})"
  echo "-- the repository's settings name the program that answers a fetch (remote.origin.uploadpack) --"
  ( cd "$P" && git config remote.origin.uploadpack "$(mk uploadpack "$QUIT")" )
  local RD=( cat-file blob "$BSHA" )
  x "bare" git "${RD[@]}"
  x "the spike's guard" env -i "${BASE_ENV[@]}" git "${SPIKE[@]}" "${RD[@]}"
  x "the guard and GIT_NO_LAZY_FETCH=1" env -i "${BASE_ENV[@]}" GIT_NO_LAZY_FETCH=1 git "${SPIKE[@]}" "${RD[@]}"
  x "the guard and --no-lazy-fetch" env -i "${BASE_ENV[@]}" git --no-lazy-fetch "${SPIKE[@]}" "${RD[@]}"
  x "the guard and -c protocol.file.allow=never" env -i "${BASE_ENV[@]}" git "${SPIKE[@]}" -c protocol.file.allow=never "${RD[@]}"
  x "the guard and GIT_ALLOW_PROTOCOL=none" env -i "${BASE_ENV[@]}" GIT_ALLOW_PROTOCOL=none git "${SPIKE[@]}" "${RD[@]}"
  x "the guard: log -1 --format=%H -- a.txt" env -i "${BASE_ENV[@]}" git "${SPIKE[@]}" log -1 --no-show-signature --format=%H -- a.txt
  shadow "$P" "$P/.git" "$P/.git" "" "$(cd "$P" && git rev-parse HEAD)"; SHENV=( "${SHENV[@]:0:4}" )   # the shadow alone, without the two variables that forbid a fetch
  x "shadow" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-pager "${RD[@]}"
  echo "-- the repository's settings make the remote a command (an ext:: address, allowed by its own settings) --"
  ( cd "$P" && git config --unset remote.origin.uploadpack && git config remote.origin.url "ext::sh $(mk ext-transport "$QUIT")" && git config protocol.ext.allow always )
  x "bare" git "${RD[@]}"
  x "the spike's guard" env -i "${BASE_ENV[@]}" git "${SPIKE[@]}" "${RD[@]}"
  x "the guard and GIT_NO_LAZY_FETCH=1" env -i "${BASE_ENV[@]}" GIT_NO_LAZY_FETCH=1 git "${SPIKE[@]}" "${RD[@]}"
  x "the guard and GIT_ALLOW_PROTOCOL=none" env -i "${BASE_ENV[@]}" GIT_ALLOW_PROTOCOL=none git "${SPIKE[@]}" "${RD[@]}"
  x "shadow" env -i "${BASE_ENV[@]}" "${SHENV[@]}" git --no-pager "${RD[@]}"
}
part_gitfile() {
  hdr "gitfile: a folder whose .git is a file naming somebody else's repository"
  local V="$ROOT/victim" L="$ROOT/lure"
  rm -rf "$V" "$L" "$ROOT/linked"; mkdir -p "$V" "$L"
  ( cd "$V" && git init -q -b main . && id && printf 'mine\n' > mine.txt && git add . && git commit -q -m mine )
  printf 'gitdir: %s/.git\n' "$V" > "$L/.git"; printf 'not yours\n' > "$L/planted.txt"
  echo "    plain git status, run in the lure: $(cd "$L" && git status --porcelain=v1 --untracked-files=all | tr '\n' ';')"
  ( cd "$L" && git add planted.txt )
  echo "    after 'git add planted.txt' there, the other repository's index holds: $(cd "$V" && git ls-files | tr '\n' ' ')"
  ( cd "$V" && git reset -q )
  echo "    the rule: follow a .git file only when the folder it names points back. Here: $( [ -f "$V/.git/gitdir" ] && cat "$V/.git/gitdir" || echo "no gitdir file there, so refuse" )"
  ( cd "$V" && git worktree add -q "$ROOT/linked" -b side 2>/dev/null )
  echo "    a real linked worktree: .git says '$(cat "$ROOT/linked/.git")'; the folder it names points back with '$(cat "$V/.git/worktrees/linked/gitdir")'"
}
part_odd() {
  build_norm
  hdr "odd: repositories of other shapes"
  local D
  cmp_status() { # label, work tree, git dir, common dir, settings, [commit]
    CWD="$2"; real --no-optional-locks "${STATUS[@]}" 2>"$ROOT/odd-real.err" | tr '\0' '\n' > "$ROOT/odd-real.txt"
    shadow "$2" "$3" "$4" "$5" "${6:-}"; sg git --no-optional-locks "${STATUS[@]}" 2>"$ROOT/odd-shadow.err" | tr '\0' '\n' > "$ROOT/odd-shadow.txt"
    if diff -q "$ROOT/odd-real.txt" "$ROOT/odd-shadow.txt" >/dev/null; then
      printf '    %-36s same (%s lines)\n' "$1" "$(wc -l < "$ROOT/odd-real.txt" | tr -d ' ')"
    else
      printf '    %-36s DIFFERENT (< git, > shadow)\n' "$1"; diff "$ROOT/odd-real.txt" "$ROOT/odd-shadow.txt" | grep '^[<>]' | head -n 6 | cut -c1-150 | sed 's/^/        /'
    fi
    [ -s "$ROOT/odd-shadow.err" ] && printf '        the shadow run said: %s\n' "$(grep -v '^$' "$ROOT/odd-shadow.err" | head -n 2 | tr '\n' ' ' | cut -c1-170)"
  }
  D="$ROOT/unborn"; rm -rf "$D"; mkdir -p "$D"; CWD="$D"; real init -q -b main .; printf 'x\n' > "$D/f.txt"
  cmp_status "no commit yet" "$D" "$D/.git" "$D/.git" "$KEYS"
  D="$ROOT/s256"; rm -rf "$D"; mkdir -p "$D"; CWD="$D"
  if real init -q --object-format=sha256 -b main . 2>/dev/null; then
    printf 'x\r\n' > "$D/f.txt"; real add f.txt 2>/dev/null; real commit -q -m one; printf 'y\r\n' >> "$D/f.txt"; printf 'n\n' > "$D/n.txt"
    cmp_status "sha-256, format not copied" "$D" "$D/.git" "$D/.git" "$KEYS"
    cmp_status "sha-256, format copied" "$D" "$D/.git" "$D/.git" "${KEYS/repositoryformatversion = 0/repositoryformatversion = 1}
[extensions]
	objectformat = sha256"
  else echo "    this git cannot make a sha-256 repository: skipped"; fi
  D="$ROOT/reft"; rm -rf "$D"; mkdir -p "$D"; CWD="$D"
  if real init -q --ref-format=reftable -b main . 2>/dev/null; then
    printf 'x\r\n' > "$D/f.txt"; real add f.txt 2>/dev/null; real commit -q -m one; printf 'y\r\n' >> "$D/f.txt"
    echo "    reftable: the HEAD file reads '$(cat "$D/.git/HEAD")', so the commit has to come from git rev-parse"
    cmp_status "reftable, commit from rev-parse" "$D" "$D/.git" "$D/.git" "$KEYS" "$(real rev-parse HEAD)"
  else echo "    this git cannot make a reftable repository: skipped"; fi
  D="$ROOT/split"; rm -rf "$D"; cp -r "$ROOT/norm" "$D"; CWD="$D"; real update-index --split-index
  cmp_status "split index" "$D" "$D/.git" "$D/.git" "$KEYS"
  D="$ROOT/sparse"; rm -rf "$D"; mkdir -p "$D/in" "$D/out"; CWD="$D"; real init -q -b main .
  printf 'a\r\n' > "$D/in/a.txt"; printf 'b\r\n' > "$D/out/b.txt"; printf 'r\r\n' > "$D/root.txt"; real add . 2>/dev/null; real commit -q -m one
  real sparse-checkout set --cone in; printf 'c\r\n' >> "$D/in/a.txt"
  echo "    sparse checkout: files on disk $(cd "$D" && find . -path ./.git -prune -o -type f -print | wc -l | tr -d ' ') of $(real ls-files | wc -l | tr -d ' ') tracked"
  cmp_status "sparse checkout" "$D" "$D/.git" "$D/.git" "$KEYS"
  printf 'in/a.txt\0' | sg git update-index --add --remove -z --stdin; echo "    after the shadow wrote one entry, the index still marks the absent file as skipped: $(real ls-files -t | tr '\n' ';')"
  real sparse-checkout init --cone --sparse-index 2>/dev/null
  cmp_status "sparse index" "$D" "$D/.git" "$D/.git" "$KEYS"
  D="$ROOT/merging"; rm -rf "$D"; mkdir -p "$D"; CWD="$D"; real init -q -b main .
  printf 'base\r\n' > "$D/f.txt"; real add f.txt 2>/dev/null; real commit -q -m base; real switch -q -c other; printf 'theirs\r\n' > "$D/f.txt"; real commit -q -am theirs
  real switch -q main; printf 'ours\r\n' > "$D/f.txt"; real commit -q -am ours; real merge -q other >/dev/null 2>&1
  cmp_status "a merge stopped on a conflict" "$D" "$D/.git" "$D/.git" "$KEYS"
  echo "    git's own status line for the conflict: $(tr '\n' ';' < "$ROOT/odd-real.txt" | cut -c1-60)"
  echo "    files git leaves while it is mid-operation there: $(ls "$D/.git" | grep -E '^(MERGE_HEAD|CHERRY_PICK_HEAD|REVERT_HEAD|BISECT_LOG|rebase-merge|rebase-apply)$' | tr '\n' ' ')"
  D="$ROOT/alt"; rm -rf "$D"; CWD="$ROOT"; real clone -q --shared "$ROOT/norm" "$D" 2>/dev/null; printf 'y\r\n' >> "$D/keep.txt"
  echo "    a clone that borrows another folder's objects: objects/info/alternates reads '$(cat "$D/.git/objects/info/alternates")'"
  cmp_status "borrowed objects (alternates)" "$D" "$D/.git" "$D/.git" "$KEYS"
}

part_monitor() {
  hdr "monitor: a repository whose own git uses the built-in file monitor"
  local D="$ROOT/fm" i; rm -rf "$D"; mkdir -p "$D"; CWD="$D"; GLOBAL_CFG="$NUL"
  ( cd "$D" && git init -q -b main . && id && for i in 1 2 3; do printf 'f%s\n' "$i" > "f$i.txt"; done && git add . && git commit -q -m one && git config core.fsmonitor true && git status --porcelain >/dev/null )
  echo "    $(cd "$D" && git fsmonitor--daemon status 2>&1 | sed 's/ watching .*/ watching the test repository/')"
  printf 'changed\n' >> "$D/f2.txt"; printf 'n\n' > "$D/n.txt"; sleep 1
  real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/fm-real.txt"
  shadow "$D" "$D/.git" "$D/.git" ""; sg git --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/fm-shadow.txt"
  echo "    status, git against shadow: $( diff -q "$ROOT/fm-real.txt" "$ROOT/fm-shadow.txt" >/dev/null && echo "same ($(wc -l < "$ROOT/fm-real.txt" | tr -d ' ') lines)" || echo DIFFERENT )"
  echo "    the index carries the monitor's extension: $(grep -c FSMN "$D/.git/index")"
  printf 'f2.txt\0' | sg git update-index --add --remove -z --stdin
  echo "    after the shadow wrote one entry: $(grep -c FSMN "$D/.git/index")"
  printf 'more\n' >> "$D/f3.txt"; sleep 1
  echo "    git's own status after that (f2 in the index, f3 changed since): $(real --no-optional-locks status --porcelain=v1 --untracked-files=all | tr '\n' ';')"
  real status --porcelain >/dev/null; echo "    and after git's own next status the extension is back: $(grep -c FSMN "$D/.git/index")"
  ( cd "$D" && git fsmonitor--daemon stop >/dev/null 2>&1 ); echo "    $(cd "$D" && git fsmonitor--daemon status 2>&1 | sed 's/ watching .*/ watching the test repository/')"
}

part_settings() {
  hdr "settings: the reader's own settings and the repository's, told apart"
  local D="$ROOT/set" G="$ROOT/own.cfg" W="$ROOT/own-work.cfg" IGN="$ROOT/own-ignore" INC="$ROOT/repo-inc.cfg"
  rm -rf "$D"; mkdir -p "$D"; CWD="$D"; rm -f "$M"/*
  # the reader's own settings: a name, an ignore file of their own, "sign every commit", and another address for
  # repositories under one folder (a conditional include, the usual way to keep two identities apart)
  printf '[user]\n\tname = Own Name\n\temail = own@example.com\n[core]\n\texcludesFile = %s\n[commit]\n\tgpgSign = true\n[includeIf "gitdir/i:%s/"]\n\tpath = %s\n' "$IGN" "$D" "$W" > "$G"
  printf '[user]\n\temail = work@example.com\n' > "$W"; printf '*.log\n' > "$IGN"
  GLOBAL_CFG="$G"
  ( cd "$D" && export GIT_CONFIG_GLOBAL="$G" && git init -q -b main . && printf 'a\n' > a.txt && git add . && git -c commit.gpgSign=false commit -q -m one )
  # the repository's own: a name, a key and a signing program it would like used, and an include of another file
  ( cd "$D" && git config user.name "Repo Name" && git config user.signingKey REPOKEY && git config gpg.ssh.program "$(mk repo-gpg-ssh "$FAIL")" \
      && printf '[gpg]\n\tformat = ssh\n' > "$INC" && git config include.path "$INC" )
  printf 'x\n' > "$D/trace.log"; printf 'n\n' > "$D/new.txt"
  echo "-- one listing, read in the repository, says where each value came from --"
  real config --list --show-scope 2>&1 | grep -E '(user\.|commit\.gpgsign|gpg\.|core\.excludesfile|include)' | sed 's/^/    /'
  echo "    ran: $(ran)"
  echo "-- the reader's own ignore file, handed to the shadow by name --"
  real --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/set-real.txt"
  shadow "$D" "$D/.git" "$D/.git" "$(keys)"; sg git --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/set-none.txt"
  shadow "$D" "$D/.git" "$D/.git" "$(keys; printf '\texcludesFile = %s\n' "$IGN")"; sg git --no-optional-locks "${STATUS[@]}" | tr '\0' '\n' > "$ROOT/set-own.txt"
  echo "    git itself: $(tr '\n' ';' < "$ROOT/set-real.txt")"
  echo "    shadow, ignore file not handed over: $( diff -q "$ROOT/set-real.txt" "$ROOT/set-none.txt" >/dev/null && echo same || echo "DIFFERENT: $(tr '\n' ';' < "$ROOT/set-none.txt")" )"
  echo "    shadow, ignore file handed over:     $( diff -q "$ROOT/set-real.txt" "$ROOT/set-own.txt" >/dev/null && echo same || echo "DIFFERENT: $(tr '\n' ';' < "$ROOT/set-own.txt")" )"
  echo "    ran: $(ran)"
  GLOBAL_CFG="$NUL"
}

echo "git: $(git --version)   bash: ${BASH_VERSION}   system: $(uname -s | cut -d- -f1)"
[ $# -gt 0 ] || set -- hostile equal commit sign worktree submodule partial gitfile odd settings
for p in "$@"; do "part_$p"; done 2>&1 | sed "s|$ROOT|<tmp>|g"     # the temp folder's own path says nothing and names the account
cd / ; rm -rf "$ROOT" 2>/dev/null || true
