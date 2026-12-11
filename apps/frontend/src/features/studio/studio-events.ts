type Listener = () => void;
const listeners = new Set<Listener>();

export function subscribeStudioAppsChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyStudioAppsChanged(): void {
  for (const listener of listeners) {
    listener();
  }
}
