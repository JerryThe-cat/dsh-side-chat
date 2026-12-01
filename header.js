// Bundled inside DSH's lazy client-module factory; React is the host singleton.
const NS = 'side-chat';
const strings = {
  zh: { title: '侧聊', open: '在侧栏打开独立对话', opening: '正在打开侧聊…', retry: '重试侧聊', empty: '当前会话还没有可继承的消息。', failed: '未能打开侧聊', loading: '正在载入侧聊…', unavailable: '侧聊无法载入。请关闭这个标签，再点主会话顶部的「侧聊」创建新分支。' },
  en: { title: 'Side chat', open: 'Open an independent conversation in the sidebar', opening: 'Opening side chat…', retry: 'Retry side chat', empty: 'This session has no messages to branch from yet.', failed: 'Could not open side chat', loading: 'Loading side chat…', unavailable: 'Side chat is unavailable. Close this tab, then select Side chat in the main conversation to start a new branch.' },
};
const css = `.dsh-local-sidechat-trigger{display:inline-flex;align-items:center;justify-content:center;gap:5px;min-height:28px;padding:3px 7px;background:transparent;color:var(--dsw-alias-label-secondary);border:0;border-radius:6px;cursor:pointer;font:inherit;font-size:13px;line-height:18px;white-space:nowrap}.dsh-local-sidechat-trigger:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}.dsh-local-sidechat-trigger:focus-visible{outline:2px solid currentColor;outline-offset:-2px}.dsh-local-sidechat-trigger:disabled{cursor:progress}.dsh-local-sidechat-trigger[data-error]{color:var(--dsw-alias-state-error-primary)}@media(max-width:540px){.dsh-local-sidechat-trigger{width:28px;padding:3px}.dsh-local-sidechat-trigger span{display:none}}`;

function SideChatButton({ openAside, notifyFailure, useAccess, t }) {
  const canFork = useAccess('session/fork');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const pending = React.useRef(false);
  if (!canFork) return null;
  const click = async () => {
    if (pending.current) return;
    pending.current = true; setBusy(true); setError('');
    try { await openAside(); }
    catch (cause) {
      const msg = cause?.code === 'side-chat/no-context' ? t('empty') : `${t('failed')}: ${cause?.message || String(cause)}`;
      setError(msg); notifyFailure(msg);
    } finally { pending.current = false; setBusy(false); }
  };
  const caption = t(busy ? 'opening' : error ? 'retry' : 'title');
  return h(React.Fragment, null, h('style', null, css), h('button', {
    type: 'button', className: 'dsh-local-sidechat-trigger', onClick: click, disabled: busy,
    'aria-label': caption, 'aria-busy': busy, title: error || (busy ? caption : t('open')), 'data-error': error || undefined,
  }, h('svg',{width:16,height:16,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:1.5,strokeLinejoin:'round',strokeLinecap:'round','aria-hidden':true},
    h('path',{d:'M3 3.5h14a1 1 0 0 1 1 1V14a1 1 0 0 1-1 1h-2v2.5L11.7 15H3a1 1 0 0 1-1-1V4.5a1 1 0 0 1 1-1Zm6.5 0V15m3-7.8h3m-3 3h2'})), h('span',null,caption)));
}

// Public sidebar operations only; the selected source is checked on both sides of the RPC.
export async function openSideChat(sidebar, sessions, source) {
  if (sidebar.mounted.getSnapshot() !== source) return;
  const tab = sidebar.tabsIn(source).find(item => item.kind === 'sidechat');
  const address = tab?.contentId ?? sideChatAddress(await sessions.getOrCreate(source));
  if (sidebar.mounted.getSnapshot() !== source) return;
  sidebar.openResource(address, { kind:'sidechat', destination:'sidebar' });
  // An open tab is the authority across refreshes. Closing it allows a fresh fork.
  sessions.forget(source);
}

export function install(ctx) {
  const sessions = createSideChatSessions(ctx);
  ctx.effect(() => ctx.locale.register(NS, strings), 'side-chat: translations');
  registerPanel(ctx);
  const slot = 'conversation.session.header.utilities';
  ctx.slots.inject(slot, () => ctx.slots.register({ name:slot, id:'one-click-side-chat', order:-20, locale:NS,
    inject: source => ({
      openAside: () => openSideChat(ctx.sidebarRight, sessions, source),
      notifyFailure: message => {
        const scope = ctx.sessions.scope(source);
        scope?.get('conversation')?.input.for(scope).notify('error',message);
      },
    }),
  }, props => h(SideChatButton, {key:props.sessionId, ...props})));
}
