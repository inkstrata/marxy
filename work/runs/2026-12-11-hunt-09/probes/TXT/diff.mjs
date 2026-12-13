import { diffFileRead } from '../../../../../packages/core/src/highlight/diff-lines.ts';
const show = (name, text) => { const lines = text.split('\n'); const r = diffFileRead(lines); console.log('==', name); lines.forEach((l, i) => console.log((r.classes[i] ?? '-').toString().replace('marxy-','').padEnd(14), JSON.stringify(r.numbers[i] ?? null).padEnd(14), JSON.stringify(l))); };
show('rename + binary + next file', [
'diff --git a/old.txt b/new.txt','similarity index 90%','rename from old.txt','rename to new.txt','index 111..222 100644','--- a/old.txt','+++ b/new.txt','@@ -1,2 +1,2 @@ ctx','-a','+b',' same','diff --git a/img.png b/img.png','index 1..2 100644','Binary files a/img.png and b/img.png differ','diff --git a/s.sh b/s.sh','old mode 100644','new mode 100755','--- a/s.sh','+++ b/s.sh','@@ -1 +1 @@','--- not a header','+++ also content','\\ No newline at end of file',''].join('\n'));
show('CRLF patch, stripped blank ctx', ['@@ -1,3 +1,3 @@\r',' a\r','\r','-b\r','+c\r',' d\r','--- x'].join('\n'));
show('format-patch', ['From 1234 Mon Sep 17 00:00:00 2001','Subject: [PATCH] x','','---',' f | 2 +-','','diff --git a/f b/f','--- a/f','+++ b/f','@@ -1 +1 @@','-x','+y','-- ','2.40.0',''].join('\n'));
show('new empty file / zero-count', ['diff --git a/e b/e','new file mode 100644','index 0000000..e69de29','@@ -0,0 +1,2 @@','+a','+b','@@ -3,0 +5 @@','+z',''].join('\n'));
