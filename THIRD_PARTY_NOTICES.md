# Third-party notices

marxy is MIT (`LICENSE`). The fonts it ships are not: each is under the SIL Open Font License 1.1,
and its licence travels with it — in `fonts/<family>/LICENSE` in this repository and as
`fonts/<Family>-OFL.txt` beside the font in the built app. The font files are
shipped unmodified.

| Component | Version / source | Licence | Shipped as |
| --- | --- | --- | --- |
| Literata (roman and italic, variable `opsz`, `wght`) | github.com/googlefonts/literata | SIL OFL 1.1 | `fonts/Literata.ttf`, `fonts/Literata-Italic.ttf`, `fonts/Literata-OFL.txt` |
| JetBrains Mono (variable `wght`) | github.com/JetBrains/JetBrainsMono | SIL OFL 1.1 | `fonts/JetBrainsMono.ttf`, `fonts/JetBrainsMono-OFL.txt` |

npm and crate dependencies are checked by `pnpm gate:licences` against the allow-list in
`scripts/allowlists/`; their licences are all MIT, Apache-2.0, BSD, ISC, CC0 or MPL-2.0.

## Libraries inside the Linux AppImage

The `.AppImage`, and no other build, carries copies of the system libraries Marxy runs on, so that it starts on a
system without them. They are taken from Ubuntu 22.04's packages when the release is built. The main ones are:

| Component | Source | Licence |
| --- | --- | --- |
| WebKitGTK and JavaScriptCore | webkitgtk.org; Ubuntu source package `webkit2gtk` | LGPL 2.1 or later, LGPL 2 or later, and BSD |
| GTK 3 | gtk.org; Ubuntu source package `gtk+3.0` | LGPL 2 or later |
| GLib | gitlab.gnome.org/GNOME/glib; Ubuntu source package `glib2.0` | LGPL 2.1 or later |

The libraries they depend on come with them, each under its own licence. The source of every one is in Ubuntu's archive
(`apt-get source <package>` on 22.04, or launchpad.net/ubuntu/jammy). Marxy links to these libraries dynamically: to
use a changed copy, unpack the AppImage with `--appimage-extract` and replace the library's file. The text of the LGPL
2.1 is in `licences/LGPL-2.1.txt` in this repository and beside this file in the Linux builds.

The `.deb` carries none of them; it names them as dependencies, and the system installs its own.
