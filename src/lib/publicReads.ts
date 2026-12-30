// Only for identical public reads. Private or permission-dependent requests
// must stay tied to their individual callers and sessions.
export function sharePublicRead<Key, Value>(load: (key: Key) => Promise<Value>) {
  const pending = new Map<Key, Promise<Value>>();
  return {
    read(key: Key): Promise<Value> {
      const current = pending.get(key);
      if (current) return current;
      const request = load(key).finally(() => {
        // An admin update can invalidate a read while it is still in flight.
        if (pending.get(key) === request) pending.delete(key);
      });
      pending.set(key, request);
      return request;
    },
    clear() {
      pending.clear();
    },
  };
}
