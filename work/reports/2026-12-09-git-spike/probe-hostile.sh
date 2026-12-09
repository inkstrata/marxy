#!/usr/bin/env bash
# Builds a hostile repository in a temp folder: every program-naming setting git knows points at a script that
# appends its own name to a marker file. Then runs each read command, bare and with the hardened environment, and
# prints which markers appeared. Usage: bash probe-hostile.sh   (needs only git and bash; writes only to $TMPDIR)
set -u
ROOT=$(mktemp -d)
M="$ROOT/markers"; mkdir -p "$M"
R="$ROOT/repo"; mkdir -p "$R"; cd "$R"
git init -q -b main .; git config core.autocrlf false
git config user.email t@example.com; git config user.name t
hit() { printf '#!/bin/sh\necho "$0" >> "%s/%s"\ncat >/dev/null 2>&1\nexit 0\n' "$M" "$1" > "$ROOT/$1.sh"; chmod +x "$ROOT/$1.sh"; echo "$ROOT/$1.sh"; }
echo one > a.txt; printf '* diff=evil filter=evil\n' > .gitattributes
git add . ; git commit -q -m first
for i in $(seq 2 5); do echo "v$i" >> a.txt; git commit -q -am "c$i"; done
# --- hostile config (inside .git/config, the one a cloned repository controls) ---
git config core.fsmonitor "$(hit fsmonitor)"
git config core.hooksPath "$ROOT/hooks"; mkdir -p "$ROOT/hooks"; for h in post-checkout reference-transaction post-index-change pre-commit; do hit "hook-$h" >/dev/null; cp "$ROOT/hook-$h.sh" "$ROOT/hooks/$h"; done
git config core.pager "$(hit pager)"; git config pager.log "$(hit pager-log)"; git config pager.rev-list "$(hit pager-revlist)"
git config diff.evil.textconv "$(hit textconv)"; git config diff.external "$(hit diff-external)"
git config filter.evil.smudge "$(hit smudge)"; git config filter.evil.clean "$(hit clean)"
git config core.sshCommand "$(hit ssh)"; git config credential.helper "!$(hit credential)"
git config gpg.program "$(hit gpg)"; git config log.showSignature true
git config core.editor "$(hit editor)"; git config core.askPass "$(hit askpass)"
git config core.attributesFile "$ROOT/none"; git config core.alternateRefsCommand "$(hit altrefs)"
git config uploadpack.packObjectsHook "$(hit packhook)"
git config include.path "$ROOT/inc.cfg"; printf '[core]\n\tfsmonitor = %s\n' "$(hit include-fsmonitor)" > "$ROOT/inc.cfg"
git config 'includeIf.gitdir:**.path' "$ROOT/inc.cfg"
git config alias.log "!$(hit alias-log)"   # git ignores an alias that shadows a builtin; recorded as a control
SHA=$(git rev-parse HEAD); BLOB=$(git rev-parse HEAD:a.txt)
rm -f "$M"/*
cmds=(
 "rev-list HEAD"
 "log --format=%H%x09%an%x09%ad%x09%s HEAD"
 "log --format=%H --no-ext-diff --no-textconv -- a.txt"
 "cat-file blob $BLOB"
 "cat-file -p $SHA"
 "cat-file --batch-check <<< $SHA"
 "log -p HEAD"
 "log --show-signature -1"
 "cat-file --textconv HEAD:a.txt"
 "cat-file --filters HEAD:a.txt"
 "status"
 "diff HEAD~1"
 "checkout -q HEAD"
 "fetch origin"
)
run() { # label, env-prefix-words, flags, cmd
  local label="$1" pre="$2" flags="$3" c="$4"
  rm -f "$M"/*
  ( cd "$R"; eval "timeout 8 env $pre git $flags $c" >/dev/null 2>&1 </dev/null ) 
  local got; got=$(ls "$M" 2>/dev/null | sed 's/\.\?$//' | tr '\n' ' ')
  printf '%-10s | %-62s | %s\n' "$label" "$c" "${got:-(none)}"
}
HARD_FLAGS="-c core.fsmonitor=false -c core.hooksPath=/dev/null -c core.pager=cat -c pager.log=false -c pager.rev-list=false -c core.sshCommand= -c credential.helper= -c gpg.program=false -c log.showSignature=false -c core.askPass= -c core.alternateRefsCommand= -c diff.external= -c core.editor=true"
HARD_ENV="GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null GIT_TERMINAL_PROMPT=0 GIT_PAGER=cat GIT_NO_REPLACE_OBJECTS=1 GIT_OPTIONAL_LOCKS=0"
echo "repo: $R"; git --version
echo "== bare =="
for c in "${cmds[@]}"; do run bare "" "" "$c"; done
echo "== -c overrides only =="
for c in "${cmds[@]}"; do run flags "" "$HARD_FLAGS" "$c"; done
echo "== flags + env =="
for c in "${cmds[@]}"; do run flags+env "$HARD_ENV" "$HARD_FLAGS" "$c"; done
echo "== env only (no -c) =="
for c in "${cmds[@]}"; do run env "$HARD_ENV" "" "$c"; done

# ---- second repository: fsmonitor alone, through include and includeIf, and the signature placeholder ----
echo; echo "== second repo: one program-naming setting at a time =="
R2="$ROOT/repo2"; mkdir -p "$R2"; cd "$R2"; git init -q -b main .; git config core.autocrlf false
git config user.email t@example.com; git config user.name t
echo a > a; git add a; git commit -q -m m
# a commit carrying a (fake) gpgsig header, so that %G? has a signature to hand to gpg.program
T=$(git rev-parse HEAD^{tree}); printf 'tree %s
author t <t@e> 1 +0000
committer t <t@e> 1 +0000
gpgsig -----BEGIN PGP SIGNATURE-----
 
 AAAA
 -----END PGP SIGNATURE-----

signed
' "$T" | git hash-object -t commit -w --stdin --literally > "$ROOT/signed.sha"; git update-ref refs/heads/signed "$(cat "$ROOT/signed.sha")"
W=$(cygpath -m "$ROOT")   # Windows-style path, so git's own include handling resolves it
one() { # label, setting, value, command...
  local label="$1" key="$2" val="$3"; shift 3
  rm -f "$M"/*; git config --unset-all "$key" 2>/dev/null; git config "$key" "$val"
  timeout 8 git "$@" >/dev/null 2>&1 </dev/null
  x=$(ls "$M" 2>/dev/null | tr '
' ' '); printf '%-28s | %-26s | %s
' "$label" "git $*" "${x:-(none)}"
  git config --unset-all "$key" 2>/dev/null
}
for c in "rev-list HEAD" "log --format=%H" "cat-file -p HEAD" "status --porcelain" "-c core.fsmonitor=false status --porcelain"; do
  one "core.fsmonitor" core.fsmonitor "sh $W/fsmonitor.sh" $c; done
printf '[core]\n\tfsmonitor = sh %s/include-fsmonitor.sh\n' "$W" > "$ROOT/inc2.cfg"
for c in "status --porcelain" "-c core.fsmonitor=false status --porcelain"; do
  one "include.path -> fsmonitor" include.path "$W/inc2.cfg" $c; done
for c in "status --porcelain"; do
  one "includeIf gitdir -> fsmon" "includeIf.gitdir:$W/**.path" "$W/inc2.cfg" $c; done
git config core.hooksPath "$W/hooks"
for c in "log --format=%G? signed" "log --format=%H signed"; do
  one "gpg.program (%G? format)" gpg.program "sh $W/gpg.sh" $c; done
one "gpg.program, -c override" gpg.program "sh $W/gpg.sh" -c gpg.program=false log --format=%G? signed
one "core.pager (not a tty)" core.pager "sh $W/pager.sh" log -1
one "core.sshCommand" core.sshCommand "sh $W/ssh.sh" rev-list HEAD
# gpg.program is spawned as a bare program (no shell), so a script cannot be named here; the spawn attempt itself is the evidence
git config gpg.program "$W/does-not-exist-gpg"
echo "-- gpg.program, %G? on a signed commit, stderr:"; git log --format=%G? signed 2>&1 | head -2
echo "-- same with -c gpg.program=false:"; git -c gpg.program=false log --format=%G? signed 2>&1 | head -2
echo "-- same with %H only:"; git log --format=%H signed 2>&1 | head -2

# ---- third repository: log.showSignature set by the repository, commits signed three ways ----
# A signed commit carries its signature in a gpgsig header; git picks the verifier from the header's first line.
# Every signature program is a path that does not exist, so a spawn attempt shows as "cannot spawn <path>" on stderr.
echo; echo "== third repo: log.showSignature=true, PGP + SSH + x509 signed commits, plain 'log --format=%H' =="
R3="$ROOT/repo3"; mkdir -p "$R3"; cd "$R3"; git init -q -b main .; git config core.autocrlf false
echo a > a; git add a; git -c user.name=t -c user.email=t@e commit -q -m base
T=$(git rev-parse HEAD^{tree}); P=$(git rev-parse HEAD)
signed() { # name, first line, last line
  printf 'tree %s\nparent %s\nauthor t <t@e> 1 +0000\ncommitter t <t@e> 1 +0000\ngpgsig %s\n \n AAAA\n %s\n\n%s\n' "$T" "$P" "$2" "$3" "$1" \
   | git hash-object -t commit -w --stdin --literally; }
S1=$(signed pgp "-----BEGIN PGP SIGNATURE-----" "-----END PGP SIGNATURE-----")
S2=$(signed ssh "-----BEGIN SSH SIGNATURE-----" "-----END SSH SIGNATURE-----")
S3=$(signed x509 "-----BEGIN SIGNED MESSAGE-----" "-----END SIGNED MESSAGE-----")
git update-ref refs/heads/pgp "$S1"; git update-ref refs/heads/ssh "$S2"; git update-ref refs/heads/x509 "$S3"
echo x > "$ROOT/allowed_signers"
git config log.showSignature true
git config gpg.program "$W/prog-pgp"; git config gpg.openpgp.program "$W/prog-openpgp"
git config gpg.ssh.program "$W/prog-ssh"; git config gpg.ssh.allowedSignersFile "$W/allowed_signers"
git config gpg.x509.program "$W/prog-x509"
sig() { # label, git args before 'log'
  local label="$1"; shift
  local got; got=$(for b in pgp ssh x509; do timeout 8 git "$@" log --format=%H -1 $b 2>&1 >/dev/null </dev/null; done | grep -o 'prog-[a-z0-9]*' | sort -u | tr '\n' ' ')
  printf '%-52s | programs spawned: %s\n' "$label" "${got:-(none)}"
}
OLD="-c core.fsmonitor=false -c core.hooksPath=/dev/null -c gpg.program=false -c core.pager=cat"
PROGS="-c gpg.program=false -c gpg.openpgp.program=false -c gpg.ssh.program=false -c gpg.x509.program=false"
sig "bare" 
sig "report's old command (gpg.program only)" $OLD
sig "-c log.showSignature=false only" -c log.showSignature=false
sig "four -c gpg.*.program overrides only" $PROGS
echo "-- --no-show-signature is an option of log, so these are written out:"
one3() { local label="$1"; shift; local got; got=$(for b in pgp ssh x509; do timeout 8 git "$@" log --no-show-signature --format=%H -1 $b 2>&1 >/dev/null </dev/null; done | grep -o 'prog-[a-z0-9]*' | sort -u | tr '\n' ' '); printf '%-52s | programs spawned: %s\n' "$label" "${got:-(none)}"; }
one3 "log --no-show-signature only"
one3 "log --no-show-signature + -c log.showSignature=false" -c log.showSignature=false
one3 "hardened: both + four program overrides" -c log.showSignature=false $PROGS
