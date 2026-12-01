// Contract-level regression tests; no browser, model calls, or real sessions are created.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { createSideChatSessions } from './fork.js';
const source='main';
function fixture() {
  const calls = [], tabs = [], notices = [], slots = new Map(), types = new Map();
  let mounted=source, cursor=27, count=0;
  const ctx={
    effect: fn=>fn(), locale:{register(){},bind(){return k=>k;}},
    slots:{inject:(_name,fn)=>fn(),register:(spec,comp)=>{slots.set(spec.name,{spec,comp});return ()=>{};}},
    resources:{register(){return ()=>{};}}, sidebarRightTabs:{register:type=>{types.set(type.kind,type);return ()=>{};}},
    sessions:{fork:async opts=>{calls.push(opts);return `child-${++count}`;},list:{getSnapshot:()=>({phase:'ready',byId:{'child-1':{}}})}},
    remote:{session:{state:async()=>({ok:true,value:{cursor}})}},
    sidebarRight:{mounted:{getSnapshot:()=>mounted}, tabsIn:()=>tabs, openResource:(address,opts)=>{notices.push([address,opts]); if (!tabs.some(t=>t.contentId===address)) tabs.push({kind:opts.kind,contentId:address});}},
  };
  return {ctx,calls,tabs,notices,slots,types,change:id=>{mounted=id;},advance:n=>{cursor=n;}};
}
async function register(f) {
  let plugin;
  const code=await readFile(new URL('client.js',import.meta.url),'utf8');
  vm.runInNewContext(code,{window:{__ModuleLoader__:{load:def=>{plugin=def.factory(name=>{assert.equal(name,'react');return {};});}}},URL,AbortController,Promise,console});
  // Cordis guards access to the remote service AND to each remote namespace.
  const remote = new Proxy(f.ctx.remote, { get(target, key) {
    if (!plugin.inject.includes('remote') || !plugin.inject.includes(`remote.${String(key)}`)) {
      throw new Error(`cannot get property \"remote.${String(key)}\" without inject`);
    }
    return Reflect.get(target,key);
  } });
  plugin.apply({...f.ctx, remote});
  return f.slots.get('conversation.session.header.utilities').spec.inject(source).openAside;
}
test('first click forks at committed cursor; reopen reuses tab; closing starts fresh',async()=>{
  const f=fixture(), open=await register(f);
  await open(); assert.equal(f.calls.length,1); assert.equal(f.calls[0].atSeq,27); assert.equal(f.calls[0].sessionId,source);
  assert.equal(f.notices[0][1].destination,'sidebar'); assert.ok(f.types.get('sidechat').canOpen(f.notices[0][0]));
  await open(); assert.equal(f.calls.length,1); assert.equal(f.tabs.length,1);
  f.tabs.length=0; f.advance(31); await open(); assert.equal(f.calls.length,2); assert.equal(f.calls[1].atSeq,31);
});
test('concurrent clicks share one fork; stale main never navigates another session',async()=>{
  const f=fixture(), open=await register(f);
  const first=open(),second=open(); f.change('elsewhere'); await Promise.all([first,second]);
  assert.equal(f.calls.length,1); assert.equal(f.notices.length,0);
  f.change(source); await open(); assert.equal(f.calls.length,1);assert.equal(f.tabs.length,1);
});
test('empty source fails without forking and can retry',async()=>{
  const f=fixture(), sessions=createSideChatSessions(f.ctx);f.advance(-1);
  await assert.rejects(sessions.getOrCreate(source),{code:'side-chat/no-context'});assert.equal(f.calls.length,0);
  f.advance(3);assert.equal(await sessions.getOrCreate(source),'child-1');
});
