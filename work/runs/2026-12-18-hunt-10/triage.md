# Hunt 10: triage

One row per finding, in id order. 22 rows, B174 to B195. Two S1: B174, a held key that repeats an action meant to
run once (a held `d` on the Tray removes piece after piece), a cause row over seven findings; and B195, typing during
the reopening's read after "Open without saving" is lost (UNO-02: by design under `docs/architecture.md:254` until the
owner ruled that rule wrong). Next held 41 rows
before this hunt, so by the skill's rule the S2 rows that break no written promise went to Later: B175 (the
transforms on markup; the guide promises only that code, maths and front matter are left alone) and B176 (Copy as on
raw HTML). The S2 rows put in Next (B177 to B183) each break a promise in `docs/`. Cause rows: B174 (held keys), B175
(transforms), B176 (Copy as targets), B177 (unfolded Source readers), B179 (the column page's place), B180 (hidden
names and the cursor), B183 (path spellings), B185 (layout chords), B186 (page places).

| Id | Title | Catcher | Verdict | Outcome |
| --- | --- | --- | --- | --- |
| BAK-01 | Hidden names switched on in the column page are off again after opening a file and taking Back | S3 | CONFIRMED | merged into B179 |
| BAK-02 | Clicking to another tab and back sends a column page to the folder it was opened at, and its tab names that folder all along | S2 | DUPLICATE of XPL-03 | merged into B179 (duplicate of XPL-03) |
| BAK-03 | Closing the left pane (or showing the tab in the other pane) drops everything the tab kept: image zoom, loaded network images, a chosen mail part, a data tree's root | S3 | CONFIRMED | B187 |
| BAK-04 | An HTML page read halfway, then looked at in Source and returned to, is back at the top, and stays there after a tab switch | S3 | CONFIRMED | merged into B186 |
| BRW-01 | Add as a place on a typed path in another case or with a trailing dot adds the folder twice and gets past the "Marxy's own folder" and "whole drive" guards | S2 | CONFIRMED | merged into B183 |
| BRW-02 | Go to folder with `C://` or `C:\\` is refused with "C: is not a folder" though the guide allows a trailing separator and `C:/` works | S3 | CONFIRMED | merged into B183 |
| BRW-03 | A column page opened on a link or junction inside a place has its pictures served from where the link leads, outside every place | S3 | PLAUSIBLE | dropped: plausible S3 (a link or junction inside a place serves its target; needs a real junction and the real window) |
| BRW-04 | "~" (compare beside) on a file kept online in the columns downloads and reads it whole, with no word that it is kept online | S3 | PLAUSIBLE | dropped: plausible S3 (`~` on a file kept online reads it whole; needs a real online placeholder) |
| CHD-01 | In Fit, holding 1, 2 or Space answers round after round, and Ctrl+1 or Cmd+1 answers too | S3 | CONFIRMED | merged into B174 |
| CHD-02 | In the columns page a held "." (or v, Space, c) flickers hidden files or the table on and off | S3 | CONFIRMED | merged into B174 |
| CHD-03 | The columns page's "~" (compare beside) does nothing on German, French, Spanish and Italian layouts | S3 | CONFIRMED | merged into B185 |
| CHD-04 | Holding d on the Tray page removes piece after piece | S2 | CONFIRMED | B174 (S1, cause row) |
| CHD-05 | Holding Delete on a focused tab closes tab after tab | S3 | CONFIRMED | merged into B174 |
| CHD-06 | The verb menu's own Enter and Space ignore a held key and any modifier, so the Enter that opened it also runs its first row | S3 | CONFIRMED | merged into B174 |
| CHD-07 | Holding Mod+. in the Line pins and unpins the same file on every auto-repeat | S3 | CONFIRMED | merged into B174 |
| CHD-08 | The side panels' "~" (compare) in Versions and Places is not heard on a layout where ~ is AltGr | S3 | PLAUSIBLE | merged into B185 (plausible) |
| HTX-01 | Copy as Slack and Jira wiki put the document's hidden HTML comments into the message | S2 | CONFIRMED | merged into B176 |
| HTX-02 | Plain text conversion drops every word inside raw HTML blocks (details/summary, div) | S2 | CONFIRMED | merged into B176 |
| HTX-03 | Copy as Jira wiki glues the words on either side of a `<br>` (and every cell line break) | S3 | CONFIRMED | merged into B176 |
| HTX-04 | Copy as Jira wiki drops raw HTML links and pictures (badges, anchors) without a trace | S3 | CONFIRMED | merged into B176 |
| HTX-05 | Smart punctuation rewrites link destinations, autolinks and comments (a dash between digits, `...`) | S2 | CONFIRMED | merged into B175 |
| HTX-06 | Straight punctuation rewrites link destinations and autolinks (en dash, ellipsis, curly quotes in a URL) | S2 | CONFIRMED | merged into B175 |
| HTX-07 | Title case and Sentence case on headings turn `&amp;` into `&Amp;` and change the `{#id}` of a heading | S2 | CONFIRMED | merged into B175 |
| HTX-08 | Collapse blank lines squeezes the blank lines inside a raw `<pre>` block | S3 | CONFIRMED | merged into B175 |
| HTX-09 | Strip bold, Strip citations and Strip emoji edit link destinations and HTML attributes | S3 | CONFIRMED | merged into B175 |
| HTX-10 | Copy as "Quote with source" writes a source link that breaks on `#`, `%`, `<T>` in the file path or title | S3 | CONFIRMED | B191 |
| KEY-01 | The Line shows Ctrl+Tab for "Next tab" on Windows and Linux, and pressing it does nothing | S3 | CONFIRMED | merged into B178 |
| KEY-02 | Holding Mod+Shift+P (or Mod+/) strobes the Line open and shut; pane chords swallow a held key, the Line's do not | S3 | CONFIRMED | merged into B174 |
| KEY-03 | In Source on Windows and Linux the Line shows "Ctrl+Shift+C" for Toggle comment, and that chord opens Copy as instead | S2 | CONFIRMED | merged into B178 |
| KEY-04 | Mod+/ (the transforms) does nothing on a layout where "/" is Shift+7 (German and most of Europe) | S3 | CONFIRMED | merged into B185 |
| KEY-05 | On a Mac, Control+letter on the page runs the bare page key (Ctrl+D removes the part, Ctrl+J moves the cursor) | S2 | PLAUSIBLE | B184 (to try in a real window: a Mac) |
| LND-01 | At launch, a scroll made while the stored place is still being read is undone when the place lands | S3 | CONFIRMED | B194 |
| NBE-01 | After moving a section, a note on a repeated first line (a code fence, "- todo", "---") stays at the old place and now sits on the other section | S2 | CONFIRMED | B182 |
| NBE-02 | An RTF document, and every Word, OpenDocument and deck page, opens at the top again after being left; the place #977 keeps for HTML and mail is not kept for them | S3 | CONFIRMED | merged into B186 |
| NBE-03 | A damaged layout.json, frame.json, trust.json or kinds.json is set aside, or its write refused, with no word in the app; only notes, history, positions and readings say so | S3 | CONFIRMED | B193 |
| NBR-01 | Copying text with a subscript in maths puts an invisible U+200B after it | S3 | CONFIRMED | B189 |
| NBR-02 | Uppercase rewrites the attribute values of raw HTML (class, id, src, title) in Markdown prose | S2 | CONFIRMED | merged into B175 |
| NBR-03 | Uppercase turns `&eacute;` into `&EACUTE;`, which the page shows as the literal text | S2 | CONFIRMED | merged into B175 |
| NBR-04 | Uppercase and Lowercase change a heading's authored id (`{#my-id}`), so links to it stop landing | S2 | CONFIRMED | merged into B175 |
| NBR-05 | Smart punctuation opens a quote after an inline HTML tag the wrong way round | S3 | CONFIRMED | merged into B175 (superseded by NBR-06) |
| NBR-06 | Smart punctuation curls the straight quotes inside HTML tags, so the tag's attributes break | S2 | CONFIRMED | merged into B175 |
| NBR-07 | Uppercase rewrites the code of a raw `<script>` or `<style>` block | S3 | CONFIRMED | merged into B175 |
| NBR-08 | In a log whose lines have no recognised head (JSON lines, a bare message), the whole file is one entry | S2 | CONFIRMED | B181 |
| NBR-09 | The heading transforms skip a setext heading that the Outline and the other transforms treat as a heading | S3 | CONFIRMED | B190 |
| SNP-01 | Copy release notes in Source copies the old newest release, not the one just typed | S3 | CONFIRMED | merged into B177 |
| SNP-02 | Copy commands and Copy output on a terminal session in Source leave out the typed commands | S3 | CONFIRMED | merged into B177 |
| SNP-03 | The Line's "Go to line N" in Source counts the saved file's lines, so with typed text it lands on the wrong line and refuses lines the editor has | S3 | CONFIRMED | merged into B177 |
| SNP-04 | "Read as" another way, with Source typed and not folded, does nothing and says nothing, yet the choice is kept | S3 | CONFIRMED | merged into B177 |
| SNP-05 | The Clip panel's "Copy the text as written", its byte count and its section copies leave out text typed in Source | S3 | CONFIRMED | merged into B177 |
| STL-01 | Hiding hidden names with the cursor on a hidden folder leaves that folder's column open and the cursor on nothing | S3 | CONFIRMED | merged into B180 |
| STL-02 | In Kits, "-" on a button whose rule sits above a switched-off kit does not take the rule away; it stacks a second one | S3 | CONFIRMED | B192 |
| UNO-01 | Show in columns over typed Source, with the column tab in the other pane, loses the question and shows no columns | S3 | CONFIRMED | B188 |
| UNO-02 | Text typed in Source while a slow file opens over it, after "Open without saving", is replaced with no question | S1 | BY-DESIGN | B195 (S1): by design under `docs/architecture.md:254`; the owner ruled that rule wrong on 18 Dec, so it is a row and the doc changes with the fix |
| UNO-03 | Comparing an earlier copy with the file, with Source typed and not folded, says "No difference" | S2 | CONFIRMED | merged into B177 |
| XPL-01 | Show in columns on a hidden file (.env, .gitignore) lists its folder with the cursor on nothing | S2 | CONFIRMED | merged into B180 |
| XPL-02 | Back to a table opens it with the cursor on nothing, not on the file just opened | S3 | CONFIRMED | merged into B179 |
| XPL-03 | Back after going into a folder in the table returns to the folder the page was opened at, not the one left | S2 | CONFIRMED | merged into B179 |
| XPL-04 | Show in columns on a Windows file opened under another letter case leaves the cursor on nothing | S3 | PLAUSIBLE | merged into B180 (plausible; the real window on Windows shows it) |

**Not reached by any catcher.** The real window (`check:tauri`) and a Mac; WebKit beyond LND's probes; quitting with
the new surfaces up; select-all copy over folds and windowed readings; the Outline (#1018) and `d` on a heading;
History's never-writes rule (cut; it waits for a catcher with `cargo test`); the narrow window's table; a real
10,000-entry image folder; the double-frame writes in `left/panels/search.ts` `land()` and `links.ts` `pageTo` after
their document changed; Versions and Places `d` under a held key (B174's helper covers them).

**Proposed axes.** The planner took the 14-day proposals into this hunt's plan: LND (now-20261210-2202) ran as LND;
PTH (now-20261217-1846) and hunt-08 WIN's spellings ran inside BRW; STO (now-20261212-1658) and hunt-08 SPL inside
NBE; SEP (now-20261212-1658) inside NBR; hunt-08 YLD folded into LND and TAB into STL. Dropped: CAC, LKY, CRX, XLS,
POS, UNT and hunt-09 MTH, LNS, TXO (reasons in `axes.md`, "Cut"). Left waiting: BIG and COL (long measurement and
WebKit runs while the owner was at the machine) and GIT.
