// Source's editor as the rendered view holds it. Types only: the editor itself is in a chunk of its own (source/editor.ts).
import type { Buffer, ReadingPosition } from '@marxy/core';
import type { TypedText } from '../drafts/patch.ts';
import type { CmStateLike } from '../source/cm-position.ts';
import type { TypedPlace } from '../source/typed.ts';

/** The reader's place in Source: `byteOffset` in the store's bytes, and the same place in the bytes as they are typed. */
export interface SourcePosition extends ReadingPosition {
  readonly typedOffset: number;
}

/** Minimal surface used by the view; CM6 types stay on the lazy chunk. */
export interface MountedSourceEditor {
  docText(): string;
  typed(of?: Uint8Array): TypedText | null;
  scrollToByte(byteOffset: number): void;
  scrollToPos(pos: number): void;
  placeAt(pos: number): TypedPlace;
  posAt(byte: number): number;
  /** The buffer the editor maps bytes through; its text is kept when it already matches. */
  replaceBuffer(buffer: Buffer): void;
  /** The buffer the editor last took (its text was equal to this one's when it was set). */
  readonly buffer: Buffer;
  destroy(): void;
  readonly view: {
    scrollDOM: HTMLElement;
    lineBlockAtHeight(height: number): { from: number };
    readonly dom: HTMLElement;
    readonly state: CmStateLike & { readonly selection: { readonly main: { readonly anchor: number; readonly head: number } } };
    dispatch(spec: { selection: { anchor: number; head: number } }): void;
  };
}
