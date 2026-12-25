// Hearing what the Rust side sends without being asked (src-tauri/src/events.rs): through a command of Marxy's, never
// Tauri's event plugin, so a page that is not the app's is refused it like any other command.
import { Channel, invoke } from '@tauri-apps/api/core';

/** Calls cb with each payload of event until the returned function is called. Resolves once the shell is sending them. */
export async function listen<T>(event: string, cb: (payload: T) => void): Promise<() => void> {
  let on = true;
  const heard = new Channel<T>((payload) => {
    if (on) cb(payload);
  });
  const id = await invoke<number>('listen_event', { event, heard });
  return () => {
    on = false;
    void invoke('unlisten_event', { id });
  };
}
