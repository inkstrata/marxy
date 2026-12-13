import { terminalLines, copyCommands, copyOutput, textLines } from '../../../../../packages/core/src/highlight/terminal-lines.ts';
import { detectKind } from '../../../../../packages/core/src/kind/detect.ts';
const sessions = {
ps: 'PS C:\\Users\\i> cd C:\\\nPS C:\\> dir C:\\Windows\\\n\n    Directory: C:\\Windows\n\nMode  Name\n-a--- x.ini\nPS C:\\> echo done\ndone\n',
ps2: 'PS C:\\Users\\i> Get-ChildItem C:\\Temp\\\nfile1.txt\nfile2.txt\nPS C:\\Users\\i> echo hi\nhi\n',
sh: '$ ls /tmp/\na b\n$ echo "x \\\n> y"\nx y\n',
hash: '# systemctl status foo\nactive\n# ls\nfoo\n',
};
for (const [k, s] of Object.entries(sessions)) {
  const lines = textLines(s);
  console.log('--', k);
  terminalLines(lines).forEach((l, i) => console.log(l.role.padEnd(12), JSON.stringify(lines[i])));
  console.log('COMMANDS', JSON.stringify(copyCommands(s)));
  console.log('OUTPUT', JSON.stringify(copyOutput(s)));
}
