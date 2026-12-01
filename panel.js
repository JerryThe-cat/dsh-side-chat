// Runs inside the lazy Client factory, using the host's React singleton.
const SIDE_TAB_ID = 'dsh-side-chat/panel';
const SIDE_SLOT = 'dsh-side-chat.conversation';
const SIDE_PREFIX = 'dsh-resource://sidechat/session/';

export function sideChatAddress(id) {
  if (typeof id !== 'string' || !id) throw new TypeError('Missing side chat session id');
  return SIDE_PREFIX + encodeURIComponent(id);
}

function sideSessionId(address) {
  if (typeof address !== 'string' || !address.startsWith(SIDE_PREFIX)) return undefined;
  try {
    const id = decodeURIComponent(address.slice(SIDE_PREFIX.length));
    return id && sideChatAddress(id) === address ? id : undefined;
  } catch { return undefined; }
}

function untilSideChatClosed(signal) {
  if (signal.aborted) return Promise.resolve();
  return new Promise(done => signal.addEventListener('abort', done, { once: true }));
}

function sideChatResources(sessions) {
  return {
    protocol: 'sidechat',
    async *open(address, { signal }) {
      let ref;
      try {
        const id = sideSessionId(address);
        if (!id) throw new Error('Invalid side chat address');
        if (signal.aborted) return;
        const retain = () => {
          // Keep independent Sessions on session/prompt, never subagents/prompt.
          if (sessions.subagentAddress(id)) throw new Error('Expected an independent Session');
          return sessions.retain(id, { source: 'sideChatPanel', signal });
        };
        try { ref = retain(); } catch (error) {
          // Persisted tab layouts can mount before the first catalog pull.
          if (signal.aborted || sessions.list.getSnapshot().phase === 'ready') throw error;
          await sessions.refresh();
          if (signal.aborted) return;
          ref = retain();
        }
        await ref.ready;
        if (signal.aborted) return;
        yield { ok: true, value: ref };
        await untilSideChatClosed(signal);
      } catch (error) {
        if (!signal.aborted) yield { ok: false, error };
      } finally {
        ref?.release();
      }
    },
  };
}

function SideChatView({ renderSlot }) {
  return renderSlot('conversation.session', { view: 'chat' });
}

function SideSessionContent({ useSession, renderFactorySlot, t }) {
  const failed = useSession(snapshot => snapshot.openState === 'error');
  if (failed) return React.createElement('div', { role: 'alert', style: { padding: 16 } }, t('unavailable'));
  // Even a cut before the first message has its own workspace-bound Session.
  // Do not show the main workspace picker or navigate to a new main Session.
  return renderFactorySlot('conversation.content', { variant: 'embedded', phase: 'active', hero: false }, {
    slots: { views: SideChatView },
  });
}

export function registerPanel(ctx) {
  const title = ctx.locale.bind('side-chat');
  const focusedRevisions = new WeakMap();
  const rootStyle = { display: 'flex', width: '100%', height: '100%', minWidth: 0, minHeight: 0 };

  function PanelTab({ useTabInfo, useResource, sessionId, SessionProvider, renderSlot, t }) {
    const { tab } = useTabInfo();
    const resource = useResource(tab.contentId);
    const ref = resource.value;
    const revision = tab.navigation.revision;
    const visible = tab.visible;
    const signal = tab.signal;
    // Only an explicit open/reveal can take focus, never layout restoration.
    React.useEffect(() => {
      if (!ref || ref.sessionId === sessionId || !visible || !revision || signal.aborted || focusedRevisions.get(signal) === revision) return;
      const frame = requestAnimationFrame(() => {
        if (signal.aborted) return;
        const scope = ref.binding.ctx;
        scope.get('conversation')?.input.for(scope).focus();
        focusedRevisions.set(signal, revision);
      });
      return () => cancelAnimationFrame(frame);
    }, [ref, sessionId, visible, revision, signal]);

    const failed = resource.status === 'failed' || resource.status === 'none' || (ref && ref.sessionId === sessionId);
    const content = failed || !ref
      ? React.createElement('div', { role: failed ? 'alert' : 'status', style: { padding: 16 } }, t(failed ? 'unavailable' : 'loading'))
      : React.createElement(SessionProvider, { key: ref.sessionId, session: ref }, renderSlot(SIDE_SLOT, {}));
    return React.createElement('section', { style: rootStyle, 'aria-label': t('title'), 'data-side-chat': '' }, content);
  }

  ctx.effect(() => ctx.resources.register(sideChatResources(ctx.sessions)), 'side-chat: session resources');
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: SIDE_TAB_ID, kind: 'sidechat', patterns: [SIDE_PREFIX + '**'],
    canOpen: address => Boolean(sideSessionId(address)), title: () => title('title'),
  }), 'side-chat: tab type');
  ctx.effect(() => ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register({
    name: 'sidebar.right.pane.tab', key: SIDE_TAB_ID, locale: 'side-chat',
    children: { [SIDE_SLOT]: { kind: 'single', scope: 'session' } },
  }, PanelTab)), 'side-chat: tab body');
  ctx.effect(() => ctx.slots.inject(SIDE_SLOT, () => ctx.slots.register({
    name: SIDE_SLOT, locale: 'side-chat',
  }, SideSessionContent)), 'side-chat: independent conversation');
}
