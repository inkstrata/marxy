// Look's contract: what its panels (the looks in the drawer, the dials in the Side) and the sections of the dials are
// given. A section is a function `mount(host, ctx) => cleanup`: it draws into `host`, reads the look through `ctx`, changes
// it only through `ctx`, and redraws what moves in `ctx.onPaint`. The page it is about is always the focused pane's own.
import type { ColumnPlace, Look, LookContext, LookState, LookTweaks, Resolved, Scheme } from '@marxy/theme';
import type { LookPage, MenuVerb, OpenTab, RowMenu } from '../../kits/context-look.ts';

export type SectionId = 'tone' | 'colours' | 'type' | 'page' | 'code' | 'adapts' | 'file';

/** What the page is showing other than what it wears, said in its head: nothing of it is kept. */
export type Seeing = { readonly kind: 'before' } | { readonly kind: 'look'; readonly name: string } | { readonly kind: 'scheme'; readonly scheme: Scheme } | null;

export interface LookCtx {
  /** Day or night as the page is seen: a view of either, else as the reader's mode decides. */
  scheme(): Scheme;
  /** Sees the whole window in `scheme`; the scheme it is in anyway, or null, ends the view. Nothing is written. */
  see(scheme: Scheme | null): void;
  /** The looks as the store has them, with the live change not yet committed laid over the look being changed. */
  state(): LookState;
  /** The look the dials change: the one the page wears (a rule may pick it), or the window's where the page keeps its own. */
  editId(): string;
  /** That look, with the reader's changes and the live change. */
  look(): Look;
  /** The look's own value of `key`, before the reader's changes (a dial's double-click returns to it). */
  own<K extends keyof LookTweaks>(key: K): Look[K];
  /** A dial moved: shown at once, written to the store a few times a second. Whatever was only being seen ends. */
  set<K extends keyof LookTweaks>(key: K, value: LookTweaks[K]): void;
  /** The reader's change to `key` taken back. */
  reset(key: keyof LookTweaks): void;
  /** Any other change to the state (a rule switched, a look removed): through the store, at once. */
  apply(next: LookState, opts?: { readonly mine?: string; readonly removed?: string }): void;
  /** What the page's look is resolved from: its kind, its path, its width. */
  page(): LookContext;
  /** What the page wears now, whatever it is being shown. */
  resolved(): Resolved;
  /** The page shown keeps its own look (a picture, a PDF): the dials change the window's. */
  unset(): boolean;
  /** The rule that gave the page its look, or null. */
  byRule(): { readonly id: string; readonly label: string } | null;
  /** The look the window wears: the one in use, or the theme's own while the theme paints; null for a theme folder. */
  worn(): string | null;

  // ---- trying, wearing, keeping ----
  /** Shows `id` on the page alone, as it is known; null goes back to what it wears. Writes nothing. */
  tryOn(id: string | null): void;
  tried(): string | null;
  /** The page as Look found it, until told otherwise. */
  before(on: boolean): void;
  isBefore(): boolean;
  seeing(): Seeing;
  /** Ends what is only being seen: Before, then a look tried, then a view. False when there was nothing to end. */
  endSeeing(): boolean;
  /** The window wears `id`, in the appearance it is known by. */
  wear(id: string): void;
  /**
   * The look the page wears (or `tweaks` over it) kept as a theme of the reader's own. Where a rule gave the page its look,
   * the rule takes the new one and the window keeps what it wears; else the window wears it. `said` is what became of it, in
   * the reader's words: the caller says it, once the page it is said on is the one that stays.
   */
  save(name: string, tweaks?: LookTweaks): { readonly look: Look; readonly said: string };
  /** The looks go back to how they were found; a theme saved since stays saved. */
  revert(): void;
  /** Whether there is anything to revert. */
  moved(): boolean;

  // ---- the window ----
  /** Runs after every repaint, with the look as it now is; returns what takes it back. */
  onPaint(cb: () => void): () => void;
  /** Where the reader's column sits in the window (config.toml `column`): the reader's own, not the look's. */
  column(): ColumnPlace;
  setColumn(place: ColumnPlace): void;
  /** The count at the page's edge while a measure dial is held; null lets it go. */
  showMeasure(chars: number | null): void;
  /** Says something short, in a notice that fades (a look saved). */
  say(text: string): void;
  copy(text: string, said: string): Promise<boolean>;
  ownColours(redraw: () => void): HTMLElement;
  tabs(): readonly OpenTab[];
  showTab(path: string): Promise<void>;
  rowMenu(el: Element, at: (target: Element) => { readonly label: string; readonly verbs: readonly MenuVerb[] } | null): RowMenu;
  /** Opens the specimen, or Fit for the document on the page, as a page of its own. */
  openPage(which: LookPage): void;
  /** Which of the two the page shows, or null. */
  ownPage(): LookPage | null;
  /** The section of the dials left open. */
  section(): SectionId | null;
  setSection(id: SectionId | null): void;
  /** Whether the looks stand at the top of the dials: the drawer cannot show them beside the Side. */
  folded(): boolean;
  /** The keys go on: from the looks to the dials (or the page, where they are not in the Side), from the dials to the page. */
  toDials(): void;
  toPage(): void;
}

/** A section of the dials: draws into `host`, returns what undoes it. */
export type LookSection = (host: HTMLElement, ctx: LookCtx) => () => void;
