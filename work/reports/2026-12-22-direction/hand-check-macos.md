# Marxy 0.2.0 by hand: macOS

Ten minutes with the installed build, on an Apple silicon Mac, macOS 13 or later, before the tag. The build is
`marxy-macos`, at the foot of the release dry run's page (Actions, `release`, the newest run on `main`). Take all
three systems' builds from the same run.

First, in a checkout of Marxy, copy the demo files out, so that nothing you do touches the repository:

```bash
cp -R fixtures/demo ~/marxy-check
```

## Install

1. Download `marxy-macos` in Safari or Chrome, not with `gh`: only a browser marks it as a download, and that is what
   makes macOS ask. Unzip it: `Marxy_0.2.0_aarch64.dmg` is a few folders down. Open it and drag Marxy to Applications.
   Replace the old one if asked.
2. Open Marxy from Applications. macOS refuses it. System Settings, Privacy and Security, **Open Anyway**, your
   password: Marxy opens. Quit it and open it again: this time nothing asks.

## Open

3. Cmd+O, then `README.md` in `marxy-check` in your home folder. The page is typeset, and `marxy-check` is listed in
   Places (Option+1).
4. In Finder, double-click `plans/pg16-upgrade-plan.md` in `marxy-check`. It opens in the same window, as a second
   tab. If another app opens instead, it was already your default for Markdown: write down which, then use Open With,
   Marxy.
5. From Places, open one of each: `reading/the-case-for-ragged-lines.pdf`, `images/harbour-at-low-water.jpg`,
   `documents/harbour-survey-2026.docx`, `sheets/tide-log-2026.xlsx`, `data/gauges.sqlite`, `data/release.json`,
   `logs/build-2026-10-14.log`, `archives/harbour-survey-2026.zip`, `media/ferry-leaving.mp4`. Each shows what is in
   it, and the video plays. A card that says why it cannot is a finding too.

## Read, edit, save, undo

6. In `plans/pg16-upgrade-plan.md`, scroll to about the middle. Cmd+E shows Source at the same place, and Cmd+E again
   comes back to it.
7. Open `encodings/harbourmaster-1998.txt`. Cmd+E, change `Issue 14` to `Issue 15`, Cmd+S. In a terminal, in the
   checkout:

   ```bash
   cmp -l fixtures/demo/encodings/harbourmaster-1998.txt ~/marxy-check/encodings/harbourmaster-1998.txt
   ```

   It says one line, `62  64  65`: byte 62, and no other.
8. Cmd+Z, Cmd+S, and the same command again: no difference. The file is byte for byte what it was.

## Another program writes the file

9. Open `notes/2026-10-14.md` in Read. In the terminal:

   ```bash
   echo "Another program was here." >> ~/marxy-check/notes/2026-10-14.md
   ```

   The new line is on the page within a second or two, and the page has not moved.
10. Cmd+E, type a word and do not save. Run the same command again. The pane says *The file changed on disk · your
   edits were kept*, and your word is still there. Cmd+P, `Take the version on disk`, Enter: the file as it is now.

## Close, and come back

11. Cmd+Option+\ puts a second pane beside the first. Cmd+, opens Settings: set **Variant** to **Light**. The page
   turns light at once.
12. In any file, Cmd+E and type a word. Close the window with the red button. It asks: *Save and close*, *Close
   without saving*, *Dismiss*. Dismiss: the window stays, with your word. Close it again, *Close without saving*.
13. Open Marxy again from Applications: the tabs, both panes and Light are back, and the word you did not save is not
   in the file. Set Variant back to what it was.

## Uninstall

14. Quit Marxy and drag it from Applications to the Trash. Double-click `~/marxy-check/README.md`: another app opens,
   or macOS asks which. Your settings stay in `~/Library/Application Support/dev.marxy.app`.

Then clear up: `rm -r ~/marxy-check`.

**Known, no need to write down:** a Markdown file of a megabyte is slow to open.

**To report:** the run's number, the system's version, and the number of any step that did not go as written, with
what you saw. A step you do not mention counts as passed. Lost or changed bytes, a file that will not open and a
window that will not start are reasons not to tag; anything else becomes a row in the tracker.
