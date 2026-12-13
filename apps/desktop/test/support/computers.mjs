// Three made-up computers for the memory shell's `computer()` (`shell.setComputer(windowsDesk)`): the explorer concepts'
// Windows desk, macOS laptop and Linux handheld. Sizes are bytes; each list starts with the startup volume.
const GB = 1_000_000_000;

/** @type {import('@marxy/shell-api').Computer}
 * A Windows desk: Home, drives by letter, a card reader, a disc drive with no disc and a share mapped as a drive. */
export const windowsDesk = {
  home: 'C:/Users/ada',
  volumes: [
    { path: 'C:/', label: 'Windows (C:)', kind: 'local', total: 953 * GB, free: 412 * GB },
    { path: 'D:/', label: 'Data (D:)', kind: 'local', total: 1863 * GB, free: 1204 * GB },
    { path: 'E:/', label: 'E:', kind: 'disc', total: 0, free: 0 },
    { path: 'F:/', label: 'CARD (F:)', kind: 'removable', total: 64 * GB, free: 9 * GB },
    { path: 'Z:/', label: 'Archive (Z:)', kind: 'network', total: 8000 * GB, free: 3100 * GB },
  ],
};

/** @type {import('@marxy/shell-api').Computer}
 * A macOS laptop: volumes by name, the startup volume at `/`, a disc image and a share under `/Volumes`. */
export const macLaptop = {
  home: '/Users/ada',
  volumes: [
    { path: '/', label: 'Macintosh HD', kind: 'local', total: 994 * GB, free: 301 * GB },
    { path: '/Volumes/Backup', label: 'Backup', kind: 'removable', total: 2000 * GB, free: 1750 * GB },
    { path: '/Volumes/Installer', label: 'Installer', kind: 'disc', total: 6 * GB, free: 0 },
    { path: '/Volumes/shared', label: 'shared', kind: 'network', total: 4000 * GB, free: 900 * GB },
  ],
};

/** @type {import('@marxy/shell-api').Computer}
 * A Linux handheld: the read-only system, home on its own volume, and the card mounted where the desktop put it. */
export const linuxHandheld = {
  home: '/home/deck',
  volumes: [
    { path: '/', label: 'System', kind: 'local', total: 5 * GB, free: 1 * GB },
    { path: '/home', label: 'home', kind: 'local', total: 442 * GB, free: 188 * GB },
    { path: '/run/media/deck/SD card', label: 'SD card', kind: 'removable', total: 512 * GB, free: 233 * GB },
  ],
};

export const computers = { windowsDesk, macLaptop, linuxHandheld };
