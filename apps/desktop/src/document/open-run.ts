// Opens that belong together and give way together to anything the reader asks for after them (open.ts decides).

/**
 * Several opens asked for one after another by one act of the reader's: one object, made by `openRun` and given to each. An
 * open of a run goes ahead only while the last thing asked of the pane is the run's own open before it. Anything asked since
 * (while that open waited, read, drew or finished, or after it) is newer than the run: the open is refused as it is asked for,
 * before it could count as the newest, and `stopped` is set. The same when the run comes to another pane, which the reader
 * has moved to meanwhile, and when a question over unsaved edits that one of its opens put up is not answered with a yes.
 */
export interface OpenRun {
  stopped: boolean;
  /** The run's last open: the open path it was asked of, and that path's count of requests then. */
  last: { readonly of: object; readonly request: number } | null;
}

export const openRun = (): OpenRun => ({ stopped: false, last: null });
