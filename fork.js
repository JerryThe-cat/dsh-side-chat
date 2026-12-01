/**
 * Private to one activation of the browser plugin. getOrCreate returns the id
 * of an ordinary, catalogued DSH Session, not a subagent address. A successful
 * fork is a persistent Host Session; only the source -> child lookup is local.
 * forget drops the association without deleting either Session. Call after a
 * settled request if the next click should start a fresh branch.
 */
export function createSideChatSessions(ctx) {
  const children = new Map();
  const pending = new Map();

  async function fork(sourceId) {
    // session/state is a passive read, including on an active first turn. Its
    // cursor is the last committed event (inclusive), NOT a token-stream or
    // UI offset. Omission of atSeq would silently omit an in-progress turn.
    const state = await ctx.remote.session.state({ sessionId: sourceId });
    if (!state.ok) {
      const failure = state.error;
      throw Object.assign(new Error(failure.message), { rpcError: failure });
    }
    const atSeq = state.value.cursor;
    if (!Number.isSafeInteger(atSeq) || atSeq < 0) {
      throw Object.assign(new Error('The source session has no committed event to fork.'), {
        code: 'side-chat/no-context',
      });
    }
    // The public sessions facade calls session/fork and catalogs the returned
    // identity. No app navigation, prompt, source interruption, or rename.
    return ctx.sessions.fork({ sessionId: sourceId, atSeq, allowMigration: false });
  }

  function getOrCreate(sourceId) {
    if (typeof sourceId !== 'string' || !sourceId.trim()) {
      return Promise.reject(new TypeError('A source session id is required.'));
    }
    const existing = children.get(sourceId);
    if (existing !== undefined) {
      const list = ctx.sessions.list.getSnapshot();
      // A reconnecting list cannot establish that the child was removed.
      if (list.phase !== 'ready' || Object.hasOwn(list.byId, existing)) {
        return Promise.resolve(existing);
      }
      children.delete(sourceId);
    }
    const inflight = pending.get(sourceId);
    if (inflight) return inflight;
    const request = fork(sourceId).then(childId => {
      children.set(sourceId, childId);
      return childId;
    }).finally(() => pending.delete(sourceId));
    pending.set(sourceId, request);
    return request;
  }

  return { getOrCreate, forget: sourceId => children.delete(sourceId) };
}
