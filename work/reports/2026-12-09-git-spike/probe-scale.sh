#!/usr/bin/env bash
# One file with 10,000 commits (every fifth commit also touches another file), then times the read commands Marxy
# would run. Usage: bash probe-scale.sh [commits]   Writes only to a temp folder.
set -eu
N=${1:-10000}; D=$(mktemp -d); cd "$D"; git init -q -b main . ; git config core.autocrlf false
node -e '
const n=+process.argv[1];let o="";let t=1700000000;
for(let i=1;i<=n;i++){const a=`line ${i}\n`.repeat(3);
 o+=`commit refs/heads/main\ncommitter t <t@e> ${t+i*60} +0000\ndata ${("change "+i).length}\nchange ${i}\n`+`M 100644 inline a.txt\ndata ${a.length}\n${a}`;
 if(i%5==0){const b=`b${i}\n`;o+=`M 100644 inline b.txt\ndata ${b.length}\n${b}`}}
process.stdout.write(o)' "$N" | git fast-import --quiet
git count-objects -vH | grep -E 'count|size-pack'
t() { local s=$(date +%s%N); "$@" > /tmp/probe-out.txt 2>&1; local e=$(date +%s%N); printf '%6d ms  %s  (%s lines)\n' $(( (e-s)/1000000 )) "$*" "$(wc -l < /tmp/probe-out.txt)"; }
FLAGS="-c core.fsmonitor=false -c core.pager=cat"
t git $FLAGS rev-list HEAD
t git $FLAGS log --format=%H%x09%an%x09%at%x09%s HEAD
t git $FLAGS log --format=%H%x09%at%x09%s --no-ext-diff --no-textconv -- a.txt
t git $FLAGS log --format=%H%x09%at%x09%s --no-ext-diff --no-textconv -- b.txt
t git $FLAGS rev-list --count HEAD
t git $FLAGS cat-file blob HEAD:a.txt
git $FLAGS rev-list HEAD | head -2000 | sed 's/$/:a.txt/' > /tmp/probe-in.txt
s=$(date +%s%N); git $FLAGS cat-file --batch < /tmp/probe-in.txt > /dev/null; e=$(date +%s%N); echo "$(( (e-s)/1000000 )) ms  cat-file --batch of 2000 blobs (one process)"
s=$(date +%s%N); for i in $(seq 1 50); do git $FLAGS cat-file blob HEAD~$i:a.txt >/dev/null; done; e=$(date +%s%N); echo "$(( (e-s)/1000000 )) ms  50 separate cat-file processes (Windows process start dominates)"
echo "temp: $D"
