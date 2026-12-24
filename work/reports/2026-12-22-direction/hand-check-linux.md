# Marxy 0.2.0 by hand: Linux

Ten minutes with the installed build, on x64, Ubuntu 22.04 or as new, before the tag. The build is `marxy-linux`, at
the foot of the release dry run's page (Actions, `release`, the newest run on `main`). Take all three systems' builds
from the same run.

First, in a checkout of Marxy, copy the demo files out, so that nothing you do touches the repository:

```bash
cp -R fixtures/demo ~/marxy-check
```

## Install

1. Download `marxy-linux` in the browser and unzip it: the two files are a few folders down, in `deb` and `appimage`.
   In a terminal in that folder: on Debian or Ubuntu, `sudo apt install ./Marxy_0.2.0_amd64.deb`; on anything else,
   Arch and CachyOS included, `chmod +x Marxy_0.2.0_amd64.AppImage`.
2. Open Marxy: from the applications list after the `.deb`, or with `./Marxy_0.2.0_amd64.AppImage`. If the AppImage
   says it needs FUSE, install FUSE 2 (`libfuse2` on Ubuntu 22.04, `libfuse2t64` on 24.04, `fuse2` on Arch) and write
   down that it asked.

## Open

3. Ctrl+O, then `README.md` in `marxy-check` in your home folder. The page is typeset, and `marxy-check` is listed in
   Places (Alt+1).
4. In the file manager, double-click `plans/pg16-upgrade-plan.md` in `marxy-check`. It opens in the same window, as a
   second tab. If another app opens instead, use Open With, Marxy. The AppImage adds itself to no menu, so with it run
   `./Marxy_0.2.0_amd64.AppImage ~/marxy-check/plans/pg16-upgrade-plan.md`: the file opens in the window that is
   already there.
5. From Places, open one of each: `reading/the-case-for-ragged-lines.pdf`, `images/harbour-at-low-water.jpg`,
   `documents/harbour-survey-2026.docx`, `sheets/tide-log-2026.xlsx`, `data/gauges.sqlite`, `data/release.json`,
   `logs/build-2026-10-14.log`, `archives/harbour-survey-2026.zip`, `media/ferry-leaving.mp4`. Each shows what is in
   it, and the video plays. A card that says why it cannot is a finding too.

## Read, edit, save, undo

6. In `plans/pg16-upgrade-plan.md`, scroll to about the middle. Ctrl+E shows Source at the same place, and Ctrl+E
   again comes back to it.
7. Open `encodings/harbourmaster-1998.txt`. Ctrl+E, change `Issue 14` to `Issue 15`, Ctrl+S. In a terminal, in the
   checkout:

   ```bash
   cmp -l fixtures/demo/encodings/harbourmaster-1998.txt ~/marxy-check/encodings/harbourmaster-1998.txt
   ```

   It says one line, `62  64  65`: byte 62, and no other.
8. Ctrl+Z, Ctrl+S, and the same command again: no difference. The file is byte for byte what it was.

## Another program writes the file

9. Open `notes/2026-10-14.md` in Read. In the terminal:

   ```bash
   echo "Another program was here." >> ~/marxy-check/notes/2026-10-14.md
   ```

   The new line is on the page within a second or two, and the page has not moved.
10. Ctrl+E, type a word and do not save. Run the same command again. The pane says *The file changed on disk · your
   edits were kept*, and your word is still there. Ctrl+P, `Take the version on disk`, Enter: the file as it is now.

## Close, and come back

11. Ctrl+Alt+\ puts a second pane beside the first. Ctrl+, opens Settings: set **Variant** to **Light**. The page
   turns light at once; if it does so only after a relaunch, write that down.
12. In any file, Ctrl+E and type a word. Close the window with the close button. It asks: *Save and close*, *Close
   without saving*, *Dismiss*. Dismiss: the window stays, with your word. Close it again, *Close without saving*.
13. Open Marxy again the way you opened it: the tabs, both panes and Light are back, and the word you did not save is
   not in the file. Set Variant back to what it was.

## Uninstall

14. After the `.deb`: `sudo apt remove marxy`, and Marxy is gone from the applications list and from Open With. The
   AppImage: delete the file. Your settings stay in `~/.config/dev.marxy.app` and `~/.local/share/dev.marxy.app`.

Then clear up: `rm -r ~/marxy-check`.

**Known, no need to write down:** a Markdown file of a megabyte is slow to open. The tray, X11 and fractional scaling
have not been tried: say so if you use one.

**To report:** the run's number, the system's version, and the number of any step that did not go as written, with
what you saw. A step you do not mention counts as passed. Lost or changed bytes, a file that will not open and a
window that will not start are reasons not to tag; anything else becomes a row in the tracker.
