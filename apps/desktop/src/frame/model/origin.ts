// Where a file came from, in words: what the system recorded when it arrived (Windows' Mark of the Web, macOS'
// where-from and quarantine flag). The record is another program's text and can be written or removed by any program, so
// it is said as a signal and the addresses are only ever text, never links.
import type { FileOrigin } from '@marxy/shell-api';

export interface OriginWords {
  /** The facts' row: where it came from, the zone or the quarantine flag. */
  readonly from: string;
  /** The page that linked to it, when the record names one. */
  readonly via: string | null;
  /** Every address as the record gave it, with the caveat, for a tooltip. */
  readonly title: string;
  /** The plain host, or null when the record names none. */
  readonly host: string | null;
}

const ZONES: Readonly<Record<number, string>> = {
  0: 'this computer',
  1: 'local network',
  2: 'trusted site',
  3: 'the internet',
  4: 'restricted site',
};

/** The host of an address as text, or null when it is not one (`about:internet`, a file path, nothing). */
export function hostOf(address: string | undefined): string | null {
  if (!address) return null;
  try {
    const url = new URL(address);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.hostname.replace(/^www\./, '') || null : null;
  } catch {
    return null;
  }
}

/** The words for a file's record, or null when it holds nothing worth a row. */
export function originWords(o: FileOrigin | null | undefined): OriginWords | null {
  if (!o) return null;
  const address = o.hostUrl ?? o.whereFroms[0];
  const page = o.referrerUrl ?? o.whereFroms[1];
  const host = hostOf(address);
  const parts: string[] = [];
  if (host) parts.push(host);
  else if (address) parts.push('an address that is not a web page');
  if (o.zoneId !== undefined && ZONES[o.zoneId]) parts.push(`zone: ${ZONES[o.zoneId]}`);
  if (o.quarantined) parts.push(o.quarantineAgent ? `quarantined by ${o.quarantineAgent}` : 'quarantined');
  if (parts.length === 0) return null;
  const lines = [address ? `From: ${address}` : null, page ? `Linked from: ${page}` : null, 'What the system recorded when the file arrived. A signal, not proof: any program can write or remove it.'];
  const via = hostOf(page);
  return { from: parts.join(' · '), via, title: lines.filter(Boolean).join('\n'), host };
}

/** A short clause for a prompt, "it was downloaded from claude.ai" or "the system marks it as from outside", or null. */
export function originSignal(o: FileOrigin | null | undefined): string | null {
  const w = originWords(o);
  if (!w) return null;
  return w.host ? `the system records it as downloaded from ${w.host}` : 'the system marks it as from outside this computer';
}
