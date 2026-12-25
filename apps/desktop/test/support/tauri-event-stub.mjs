/** Channels by listener id; `emit` tells the ones registered now, and nobody else, as src-tauri/src/events.rs does. */
const listeners = new Map();
let nextId = 1;
export const emit = (name, payload) => {
  for (const { event, heard } of [...listeners.values()]) if (event === name) heard.onmessage(payload);
};
/** The channels registered now for `event`: a test keeps one to send on it after its listener stopped, as a message on its way. */
export const channelsOf = (event) => [...listeners.values()].filter((l) => l.event === event).map((l) => l.heard);
/** Set `hold.listen` to a promise to keep every `listen_event` from answering (and registering) until it settles, as a slow IPC round trip. */
export const hold = { listen: null };
export const listenEvent = async ({ event, heard }) => {
  if (hold.listen) await hold.listen;
  listeners.set(nextId, { event, heard });
  return nextId++;
};
export const unlistenEvent = ({ id }) => void listeners.delete(id);
/** Tauri's Channel, as far as the shell uses it: the callback the messages sent to it reach. */
export class Channel {
  constructor(onmessage) {
    this.onmessage = onmessage;
  }
}
