// Generated with node build.mjs. DSH supplies its own React singleton.
window.__ModuleLoader__.load({id:'@local/dsh-temp-side-chat',factory(require){
'use strict'; const React=require('react'), h=React.createElement;
// Page-local lifetime only. Nothing here is a Session, browser storage item or URL parameter.
function createEphemeralStore(transport) {
  const sources = new Map(), records = new Map();
  let next = 0, disposed = false;
  const clean = () => ({messages:[], draft:'', loading:false, contextFailed:false, busy:false, error:''});
  const text = (code, fallback) => transport.describe?.(code) || fallback;
  function open(source) {
    if (disposed || typeof source !== 'string' || !source) throw new Error('Invalid conversation');
    if (sources.has(source)) return records.get(sources.get(source)).record;
    const key = String(++next), listeners = new Set();
    let state = {...clean(),loading:true}, snapshot = null, ended = false, job = null;
    const opening = new AbortController();
    function set(patch) { state={...state,...patch}; for(const cb of [...listeners]) cb(); }
    function cancel() {
      if (!job) return;
      const old = job; job = null; old.controller.abort();
      set({busy:false, messages:old.before, draft:state.draft || old.question});
    }
    function destroy() {
      ended = true; opening.abort(); job?.controller.abort(); job=null; snapshot=null;
      set(clean()); listeners.clear();
    }
    async function send(value) {
      if(ended || state.loading || job || snapshot === null || !value?.trim()) return;
      const question=value.trim();
      if(question.length>4000) { set({error:text('tooLong','Question exceeds 4,000 characters.')});return; }
      // Keep a bounded number of completed messages per open tab. Old text is never spilled to disk.
      const before=state.messages, outgoing=[...before,{role:'user',content:question}];
      const current={controller:new AbortController(),before,question}; job=current;
      set({busy:true,error:'',draft:'',messages:outgoing});
      try {
        const reply=await transport.ask(source,snapshot,outgoing,current.controller.signal);
        if(ended || job!==current) return;
        if(typeof reply!=='string' || !reply.trim()) throw new Error(text('emptyReply','No text returned.'));
        job=null; set({busy:false, messages:[...outgoing,{role:'assistant',content:reply}].slice(-120)});
      } catch(e) {
        if(ended || job!==current) return;
        job=null; set({busy:false,error:e?.message || text('requestFailed','Request failed.'),messages:before,draft:state.draft || question});
      }
    }
    const record = {key,source,getSnapshot:()=>state,subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);},
      setDraft(draft){if(!ended && !job) set({draft:String(draft)});},stop:cancel,send};
    records.set(key,{record,destroy});sources.set(source,key);
    (async()=>{try {
      const value=await transport.snapshot(source,opening.signal);
      if(!ended){ snapshot=value;set({loading:false}); }
    } catch(e){if(!ended)set({loading:false,contextFailed:true,error:e?.message || text('requestFailed','Request failed.')});}})();
    return record;
  }
  function close(key) {const entry=records.get(key);if(!entry)return;records.delete(key);sources.delete(entry.record.source);entry.destroy();}
  return {open,get:key=>records.get(key)?.record,close,dispose(){disposed=true;for(const key of [...records.keys()])close(key);}};
}

// Bound visible text only. Always keep the latest question, and add prior complete pairs.
function recentForRequest(messages) {
  const last = messages[messages.length-1];
  if(!last || last.role!=='user') throw new Error('Expected a question');
  const out=[{role:'user',text:last.content}], limit=48000;
  let total=last.content.length;
  for(let i=messages.length-3;i>=0 && out.length+2<=25;i-=2){
    const q=messages[i],a=messages[i+1];
    if(q.role!=='user'||a.role!=='assistant') break;
    const reply=a.content.slice(0,12000),n=q.content.length+reply.length;
    if(total+n>limit) break;
    out.unshift({role:'user',text:q.content},{role:'assistant',text:reply});total+=n;
  }
  return out;
}
function createTransport(t, fetcher=globalThis.fetch.bind(globalThis)) {
  async function post(action,body,signal) {
    // Document-relative like DSH's own RPC carrier; deployments can be mounted at /dsh/.
    let res;try {res=await fetcher('api/temp-side-chat/'+action,{method:'POST',credentials:'same-origin',redirect:'error',cache:'no-store',headers:{'content-type':'application/json','accept':'application/json'},body:JSON.stringify(body),signal});}
    catch(e){if(signal.aborted)throw e;throw new Error(t('network'));}
    if(!res.ok){
      if(res.status===401||res.status===403)throw new Error(t('access'));
      if(res.status===429)throw new Error(t('limit'));
      if(res.status===404 && action==='snapshot')throw new Error(t('missing'));
      // Only the Host's bounded, deliberately public diagnostic text is eligible for display.
      let detail='';if(res.headers.get('content-type')?.includes('application/json')){try{const data=await res.json();if(typeof data.error==='string')detail=data.error.slice(0,200);}catch{}}
      throw new Error(`${t('requestFailed')} (${res.status})${detail?' · '+detail:''}`);
    }
    return res.json();
  }
  return {describe:t,
    async snapshot(source,signal){const data=await post('snapshot',{sessionId:source},signal);if(typeof data.context!=='string')throw new Error(t('requestFailed'));return data.context;},
    async ask(source,context,messages,signal){const data=await post('ask',{sessionId:source,context,messages:recentForRequest(messages)},signal);if(typeof data.answer!=='string')throw new Error(t('emptyReply'));return data.answer;},
  };
}

// Browser module source. Build inside DSH's lazy factory with the host's React and h.
// The sidebar may save ADDRESS as layout metadata. It is a constant: neither the
// transcript, its lookup key, nor a captured context is part of the address/title.
const UI_NS = 'local-temp-side-chat';
const KIND = 'local-temp-side-chat';
const TAB_ID = 'local-temp-side-chat.panel';
const ADDRESS = 'dsh-resource://local-temp-side-chat/chat';
const HEADER = 'conversation.session.header.utilities';
const PANEL = 'sidebar.right.pane.tab';
const UI_TEXT = {
  zh: {
    title:'临时侧聊', open:'打开临时侧聊；不创建分支', about:'关闭标签或刷新即清空；收起侧栏可继续。',
    empty:'想从主话题岔开问点什么？', intro:'回答参考打开时主对话中最近的文字和你的问题。这里只聊天，不调用工具或改动文件。',
    reset:'之前的临时侧聊已清空', restart:'开始新的侧聊', me:'你', assistant:'助手', transcript:'临时侧聊记录',
    contextFailed:'上下文未能载入，暂时无法发送。如果有草稿，请先复制，再关闭这个标签，重新打开临时侧聊。', loading:'正在读取上下文…', working:'正在回答…', draft:'侧聊消息', placeholder:'问一个相关问题…',
    send:'发送', stop:'停止', keys:'Enter 发送，Shift + Enter 换行', copy:'复制', copied:'已复制', copyFailed:'无法访问剪贴板，请选中文字复制。',
    openFailed:'无法打开临时侧聊：', sendFailed:'发送失败：', unavailable:'临时侧聊不可用。',
  },
  en: {
    title:'Temporary chat', open:'Open a temporary side chat without creating a branch', about:'Close the tab or refresh to clear. Collapse the sidebar to keep it.',
    empty:'A question on the side?', intro:'Replies use recent text captured from the main conversation and your question. Chat only; no tools or file changes.',
    reset:'The previous temporary chat was cleared', restart:'Start a new side chat', me:'You', assistant:'Assistant', transcript:'Temporary chat messages',
    contextFailed:'Context could not be loaded, so sending is disabled. Copy any draft, close this tab, and reopen temporary chat.', loading:'Reading context…', working:'Replying…', draft:'Side chat message', placeholder:'Ask a related question…',
    send:'Send', stop:'Stop', keys:'Enter to send · Shift + Enter for a new line', copy:'Copy', copied:'Copied', copyFailed:'Clipboard unavailable. Select the text to copy it.',
    openFailed:'Could not open side chat: ', sendFailed:'Could not send: ', unavailable:'Temporary chat unavailable.',
  },
};
const STYLE = `
.tsc-head,.tsc-btn{font:inherit;color:inherit;background:transparent;border:0;border-radius:6px;cursor:pointer}.tsc-head{display:inline-flex;align-items:center;gap:5px;min-height:28px;padding:3px 7px;color:var(--dsw-alias-label-secondary);font-size:13px;white-space:nowrap}.tsc-head:hover,.tsc-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}.tsc-head:focus-visible,.tsc-btn:focus-visible,.tsc-input:focus-visible,.tsc-log:focus-visible{outline:2px solid currentColor;outline-offset:-2px}.tsc-pane{box-sizing:border-box;display:flex;flex-direction:column;width:100%;height:100%;min-height:0;min-width:0;overflow:hidden;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.5}.tsc-note{font-size:12px;color:var(--dsw-alias-label-secondary);padding:8px 14px;border-bottom:1px solid var(--dsw-alias-border-l3)}.tsc-log{min-height:0;flex:1;overflow:auto;overscroll-behavior:contain;padding:0 14px}.tsc-empty{padding:24px 0;max-width:38ch}.tsc-empty strong,.tsc-row strong{font-weight:600}.tsc-empty p{margin:5px 0 0;color:var(--dsw-alias-label-secondary)}.tsc-row{padding:11px 0;border-bottom:1px solid var(--dsw-alias-border-l3)}.tsc-row:last-child{border-bottom:0}.tsc-line,.tsc-actions{display:flex;align-items:center;gap:8px;justify-content:space-between}.tsc-line{font-size:12px;color:var(--dsw-alias-label-secondary);margin-bottom:3px}.tsc-text{white-space:pre-wrap;overflow-wrap:anywhere;user-select:text;tab-size:4}.tsc-btn{padding:4px 9px;min-height:28px;line-height:18px;flex-shrink:0}.tsc-copy{padding:0 5px;min-height:24px;font-size:12px}.tsc-btn:disabled{cursor:default;opacity:.5}.tsc-compose{padding:10px 12px;border-top:1px solid var(--dsw-alias-border-l3)}.tsc-input{display:block;box-sizing:border-box;background:var(--dsw-alias-bg-layer-1);color:inherit;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;padding:8px 10px;font:inherit;line-height:1.4;width:100%;min-width:0;resize:vertical;min-height:3.5em;max-height:24vh}.tsc-actions{margin-top:5px;flex-wrap:wrap}.tsc-hint,.tsc-status{font-size:12px;color:var(--dsw-alias-label-secondary)}.tsc-primary{background:var(--dsw-alias-interactive-bg-hover);font-weight:600}.tsc-error{color:var(--dsw-alias-state-error-primary);font-size:13px;overflow-wrap:anywhere}.tsc-actions .tsc-btn{margin-inline-start:auto}.tsc-head-error{font-size:12px;max-width:20ch;overflow-wrap:anywhere}.tsc-restored{padding:14px}.tsc-restored .tsc-btn{margin-top:8px}@media(max-width:540px){.tsc-head span{display:none}.tsc-head{padding:3px;width:28px;justify-content:center}}`;

function TempChatIcon() {
  return h('svg',{width:16,height:16,viewBox:'0 0 20 20',fill:'none',stroke:'currentColor',strokeWidth:1.5,strokeLinecap:'round',strokeLinejoin:'round','aria-hidden':true},
    h('path',{d:'M3 3.5h14v11H14v3l-4-3H3zM9 3.5v11m3-7.4h2.4m-2.4 3h1.3'}));
}
function Style() { return h('style',null,STYLE); }
function CopyReply({text,t}) {
  const [notice,setNotice]=React.useState('');
  React.useEffect(()=>{if(!notice)return; const timer=setTimeout(()=>setNotice(''),2500); return ()=>clearTimeout(timer);},[notice]);
  async function copy(){try {await navigator.clipboard.writeText(text);setNotice('copied');}catch{setNotice('copyFailed');}}
  return h('div',null,h('button',{type:'button',className:'tsc-btn tsc-copy',onClick:copy},t('copy')),
    notice&&h('span',{role:'status'},t(notice)));
}
function ChatBody({record,tab,t,focusedRevision}) {
  const subscribe=React.useCallback(fn=>record.subscribe(fn),[record]);
  const read=React.useCallback(()=>record.getSnapshot(),[record]);
  const state=React.useSyncExternalStore(subscribe,read);
  const editor=React.useRef(null), scroll=React.useRef(null), follow=React.useRef(true), submitting=React.useRef(false);
  const [localError,setLocalError]=React.useState('');
  const visible=tab.visible, revision=tab.navigation.revision, signal=tab.signal;
  React.useEffect(()=>{
    if(!visible||!revision||signal.aborted||focusedRevision.get(signal)===revision)return;
    editor.current?.focus({preventScroll:true});focusedRevision.set(signal,revision);
  },[visible,revision,signal,focusedRevision]);
  React.useLayoutEffect(()=>{const box=scroll.current;if(box&&visible&&follow.current)box.scrollTop=box.scrollHeight;},[visible,state.messages,state.busy]);
  const sendable=!state.contextFailed&&!state.loading&&!state.busy&&Boolean(state.draft.trim());
  async function send(){
    if(!sendable||submitting.current)return;
    submitting.current=true;setLocalError('');follow.current=true;
    try {await record.send(state.draft);}catch(e){setLocalError(t('sendFailed')+(e?.message||String(e)));}
    finally{submitting.current=false;}
  }
  function keyDown(e){if(e.key!=='Enter'||e.shiftKey||e.altKey||e.ctrlKey||e.metaKey||e.nativeEvent?.isComposing||e.nativeEvent?.keyCode===229)return;
    e.preventDefault();void send();}
  return h('section',{className:'tsc-pane','aria-label':t('title')},h(Style),
    h('div',{className:'tsc-note'},t('about')),
    h('div',{className:'tsc-log',ref:scroll,role:'region','aria-label':t('transcript'),tabIndex:0,
      onScroll:e=>{const n=e.currentTarget;follow.current=n.scrollHeight-n.scrollTop-n.clientHeight<60;}},
      !state.messages.length&&h('div',{className:'tsc-empty'},h('strong',null,t('empty')),h('p',null,t('intro'))),
      state.messages.map((m,i)=>h('article',{className:'tsc-row',key:i},h('div',{className:'tsc-line'},h('strong',null,t(m.role==='user'?'me':'assistant')),m.content&&h(CopyReply,{text:m.content,t})),h('div',{className:'tsc-text'},m.content)))),
    h('form',{className:'tsc-compose',onSubmit:e=>{e.preventDefault();void send();}},
      h('div',{className:'tsc-status',role:'status'},state.contextFailed?t('contextFailed'):state.loading?t('loading'):state.busy?t('working'):''),
      (localError||state.error)&&h('div',{className:'tsc-error',role:'alert'},localError||state.error),
      h('textarea',{className:'tsc-input',ref:editor,rows:2,maxLength:4000,readOnly:state.busy,autoComplete:'off','aria-label':t('draft'),placeholder:t('placeholder'),value:state.draft,
        onChange:e=>record.setDraft(e.target.value),onKeyDown:keyDown}),
      h('div',{className:'tsc-actions'},h('span',{className:'tsc-hint'},t('keys')),
        state.busy?h('button',{type:'button',className:'tsc-btn tsc-primary',onClick:()=>record.stop()},t('stop')):
          h('button',{type:'submit',className:'tsc-btn tsc-primary',disabled:!sendable},t('send')))));
}

function installUI(ctx,store) {
  // These maps are activation-local; no localStorage/Session log is read or written.
  const keys=new Map(), listeners=new Map(), focusedRevision=new WeakMap();
  const sidebar=ctx.sidebarRight, title=ctx.locale.bind(UI_NS);
  function notify(source){for(const fn of listeners.get(source)||[])fn();}
  function readRecord(source){const key=keys.get(source);return key===undefined?undefined:store.get(key);}
  function subscribe(source,fn){let set=listeners.get(source);if(!set)listeners.set(source,set=new Set());set.add(fn);
    return ()=>{set.delete(fn);if(!set.size)listeners.delete(source);};}
  function open(source){
    if(!source||sidebar.mounted.getSnapshot()!==source)return;
    const previous=readRecord(source); const record=store.open(source);
    if(!record||record.source!==source)throw new Error(title('unavailable'));
    keys.set(source,record.key);
    try {sidebar.openResource(ADDRESS,{kind:KIND,destination:'sidebar'});}
    catch(e){if(!previous){keys.delete(source);store.close(record.key);}throw e;}
    notify(source);
  }
  function close(source,tab){
    // DSH invokes this synchronously *before* a tab's explicit removal/replacement.
    // Tab movement/collapse/switch are not removal. A copied occurrence may still be live.
    if(tab.kind!==KIND||tab.contentId!==ADDRESS)return;
    const tabs=sidebar.tabsIn(source);
    if(!tabs.some(row=>row.id===tab.id&&row.kind===KIND&&row.contentId===ADDRESS))return;
    if(tabs.some(row=>row.id!==tab.id&&row.kind===KIND&&row.contentId===ADDRESS))return;
    const record=readRecord(source);
    if(!record||record.source!==source)return;
    keys.delete(source);store.close(record.key);notify(source);
  }
  function Header({openTemp,t}){
    const [error,setError]=React.useState('');
    function click(){setError('');try{openTemp();}catch(e){setError(t('openFailed')+(e?.message||String(e)));}}
    return h(React.Fragment,null,h(Style),h('button',{className:'tsc-head',type:'button',onClick:click,title:t('open'),'aria-label':t('title')},h(TempChatIcon),h('span',null,t('title'))),
      error&&h('span',{className:'tsc-head-error tsc-error',role:'alert'},error));
  }
  function Tab({sessionId,useTabInfo,t}){
    const {tab}=useTabInfo();
    const subscribeBinding=React.useCallback(fn=>subscribe(sessionId,fn),[sessionId]);
    const getBinding=React.useCallback(()=>readRecord(sessionId),[sessionId]);
    const record=React.useSyncExternalStore(subscribeBinding,getBinding);
    const [error,setError]=React.useState('');
    if(record&&record.source===sessionId)return h(ChatBody,{key:record.key,record,tab,t,focusedRevision});
    return h('section',{className:'tsc-pane tsc-restored','aria-label':t('title')},h(Style),h('strong',null,t('reset')),
      h('p',null,t('about')),h('div',null,h('button',{type:'button',className:'tsc-btn tsc-primary',onClick:()=>{setError('');try{open(sessionId);}catch(e){setError(t('openFailed')+(e?.message||String(e)));}}},t('restart'))),
      error&&h('div',{role:'alert',className:'tsc-error'},error));
  }
  ctx.effect(()=>ctx.locale.register(UI_NS,UI_TEXT),'temp-chat: translations');
  ctx.effect(()=>ctx.sidebarRightTabs.register({id:TAB_ID,kind:KIND,patterns:[ADDRESS],canOpen:address=>address===ADDRESS,title:()=>title('title')}),'temp-chat: sidebar type');
  ctx.effect(()=>sidebar.registerCloseHandler(KIND,close),'temp-chat: explicit last-tab close');
  ctx.effect(()=>ctx.slots.inject(PANEL,()=>ctx.slots.register({name:PANEL,key:TAB_ID,locale:UI_NS},Tab)),'temp-chat: panel');
  ctx.effect(()=>ctx.slots.inject(HEADER,()=>ctx.slots.register({name:HEADER,id:'one-click-temporary-chat',order:-19,locale:UI_NS,inject:source=>({openTemp:()=>open(source)})},Header)),'temp-chat: header');
  ctx.effect(()=>()=>{keys.clear();listeners.clear();},'temp-chat: view state');
  // The caller owns store.dispose() when its plugin activation ends.
}

return {inject:['locale','slots','sidebarRight','sidebarRightTabs'],apply(ctx){
 const ns='local-temp-side-chat.network';
 ctx.effect(()=>ctx.locale.register(ns,{zh:{network:'连接失败，请检查网络再试。',access:'当前账号不能使用临时侧聊，请确认已登录且具有所有者权限。',missing:'主会话不可用。',limit:'请求较多，请稍后再试。',requestFailed:'侧聊请求失败',emptyReply:'没有收到文字回复。',tooLong:'问题不能超过 4000 字符。'},en:{network:'Connection failed; check your connection and retry.',access:'An authenticated owner connection is required.',missing:'Main session unavailable.',limit:'Too many requests; try again shortly.',requestFailed:'Side-chat request failed',emptyReply:'No text returned.',tooLong:'Questions are limited to 4,000 characters.'}}),'temp-chat: network text');
 const store=createEphemeralStore(createTransport(ctx.locale.bind(ns)));
 ctx.effect(()=>()=>store.dispose(),'temp-chat: dispose all page state'); installUI(ctx,store);
}};}});
