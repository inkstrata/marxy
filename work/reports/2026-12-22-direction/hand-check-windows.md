# Marxy 0.2.0 by hand: Windows

Ten minutes with the installed build, on Windows 10 or 11 on x64, before the tag. The build is `marxy-windows`, at the
foot of the release dry run's page (Actions, `release`, the newest run on `main`). Take all three systems' builds from
the same run.

First, in a checkout of Marxy, copy the demo files out, so that nothing you do touches the repository:

```powershell
Copy-Item -Recurse fixtures\demo $HOME\marxy-check
```

## Install

1. Download `marxy-windows` in the browser, not with `gh`: only a browser marks it as a download, and that is what
   makes SmartScreen ask. Extract it in File Explorer: `Marxy_0.2.0_x64-setup.exe` is a few folders down. Run it.
2. SmartScreen says it protected your PC: **More info**, **Run anyway**. The installer asks for no administrator. Open
   Marxy from the Start menu.

## Open

3. Ctrl+O, then `README.md` in `marxy-check` in your home folder. The page is typeset, and `marxy-check` is listed in
   Places (Alt+1).
4. In File Explorer, double-click `plans/pg16-upgrade-plan.md` in `marxy-check`. It opens in the same window, as a
   second tab. If another app opens instead, it was already your default for Markdown: write down which, then use Open
   with, Marxy.
5. From Places, open one of each: `reading/the-case-for-ragged-lines.pdf`, `images/harbour-at-low-water.jpg`,
   `documents/harbour-survey-2026.docx`, `sheets/tide-log-2026.xlsx`, `data/gauges.sqlite`, `data/release.json`,
   `logs/build-2026-10-14.log`, `archives/harbour-survey-2026.zip`, `media/ferry-leaving.mp4`. Each shows what is in
   it, and the video plays. A card that says why it cannot is a finding too.

## Read, edit, save, undo

6. In `plans/pg16-upgrade-plan.md`, scroll to about the middle. Ctrl+E shows Source at the same place, and Ctrl+E
   again comes back to it.
7. Open `encodings/harbourmaster-1998.txt`. Ctrl+E, change `Issue 14` to `Issue 15`, Ctrl+S. In a terminal, in the
   checkout:

   ```powershell
   fc.exe /b fixtures\demo\encodings\harbourmaster-1998.txt $HOME\marxy-check\encodings\harbourmaster-1998.txt
   ```

   It says one line, `0000003D: 34 35`: one byte, and no other.
8. Ctrl+Z, Ctrl+S, and the same command again: no difference. The file is byte for byte what it was.

## Another program writes the file

9. Open `notes/2026-10-14.md` in Read. In the terminal:

   ```powershell
   Add-Content $HOME\marxy-check\notes\2026-10-14.md "Another program was here."
   ```

   The new line is on the page within a second or two, and the page has not moved.
10. Ctrl+E, type a word and do not save. Run the same command again. The pane says *The file changed on disk · your
   edits were kept*, and your word is still there. Ctrl+P, `Take the version on disk`, Enter: the file as it is now.

## Close, and come back

11. Ctrl+Alt+\ puts a second pane beside the first. Ctrl+, opens Settings: set **Variant** to **Light**. The page
   turns light at once.
12. In any file, Ctrl+E and type a word. Close the window with the close button. It asks: *Save and close*, *Close
   without saving*, *Dismiss*. Dismiss: the window stays, with your word. Close it again, *Close without saving*.
13. Open Marxy again from the Start menu: the tabs, both panes and Light are back, and the word you did not save is
   not in the file. Set Variant back to what it was.

## Uninstall

14. Settings, Apps, Installed apps, Marxy, Uninstall. Leave **Delete the application data** unticked if this is your
   own Marxy: it holds your settings, notes and earlier copies. Marxy is gone from the Start menu, and Open with on a
   `.md` file no longer offers it.

Then clear up: `Remove-Item -Recurse $HOME\marxy-check`.

**Known, no need to write down:** a Markdown file of a megabyte is slow to open.

**To report:** the run's number, the system's version, and the number of any step that did not go as written, with
what you saw. A step you do not mention counts as passed. Lost or changed bytes, a file that will not open and a
window that will not start are reasons not to tag; anything else becomes a row in the tracker.
