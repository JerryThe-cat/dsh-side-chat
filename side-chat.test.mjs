import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
import {createEphemeralStore} from './store.js';
import {createTransport,recentForRequest} from './transport.js';
import {apply,captureContext} from './index.js';
const turn=()=>new Promise(r=>setImmediate(r));
function defer(){let resolve;const promise=new Promise(r=>resolve=r);return {resolve,promise};}
const main='main42', msg=(role,text)=>({role,text}), user=text=>({type:'user/message',data:{source:{kind:'user'},content:[{type:'text',text}]}});
const visible={session:{id:main,cwd:'/example'},events:[user('visible question'),{type:'tool/result',data:{content:'hidden tool'}},{type:'assistant/message',data:{message:{content:[{type:'thinking',text:'hidden reasoning'},{type:'text',text:'visible reply'}]}}}]};
function host(){const routes=new Map(), llmCalls=[],cleanups=[];let reads=0;
  apply({effect:fn=>cleanups.push(fn()), connection:{fetch:{register:route=>{routes.set(route.path,route);return ()=>routes.delete(route.path);}}},sessionQuery:{readSurface:async()=>{reads++;return visible;},inspectSession:async(id,fn)=>fn({id,header:{cwd:'/test'}})},sessionProjections:{snapshot:()=>({values:{modelSelection:{next:{provider:'TEST',model:'TEST-MODEL'}}}})},agentDefaultModel:{currentSelection:()=>{throw Error('should use selected model');}},llm:{async *stream(options){llmCalls.push(options);yield {type:'text-delta',text:'sample answer'};yield {type:'finish',reason:{kind:'stop'}};}}});
  const call=(path,init)=>routes.get('/'+path).fetch(new Request('https://example.invalid/dsh/'+path,init));
  return {call,llmCalls,reads:()=>reads,destroy:()=>cleanups.reverse().forEach(fn=>fn?.())};
}
test('end to end: snapshot + two turns, original text is frozen, no agent/session/tool APIs',async()=>{
  const f=host();const store=createEphemeralStore(createTransport(k=>k,f.call)); const rec=store.open(main);
  await turn();assert.equal(f.llmCalls.length,0);await rec.send('one');assert.equal(store.open(main),rec);await rec.send('two');
  assert.equal(f.reads(),1);assert.equal(rec.getSnapshot().messages.length,4);
  const options=f.llmCalls[1];assert.equal(options.provider,'TEST');assert.equal(options.model,'TEST-MODEL');assert.equal(options.tools,undefined);assert.equal(options.sessionId,undefined);
  const body=JSON.parse(options.messages[0].content[0].text);assert.match(body.sourceContext,/visible reply/);assert.doesNotMatch(body.sourceContext,/hidden/);assert.deepEqual(body.priorSideChat,[msg('user','one'),msg('assistant','sample answer')]);assert.equal(body.question,'two');
  store.close(rec.key);assert.equal(store.get(rec.key),undefined);assert.equal(rec.getSnapshot().messages.length,0);assert.notEqual(store.open(main).key,rec.key);store.dispose();f.destroy();
});
test('last-tab close cancels request and late answer cannot resurrect history',async()=>{
  const wait=defer();let signal;const store=createEphemeralStore({snapshot:async()=>'',ask:(_s,_c,_m,s)=>{signal=s;return wait.promise;}});const record=store.open(main);await turn();record.setDraft('secret');const done=record.send('secret');assert.ok(signal);store.close(record.key);assert.equal(signal.aborted,true);wait.resolve('old answer');await done;assert.deepEqual(record.getSnapshot().messages,[]);assert.equal(record.getSnapshot().draft,'');store.dispose();
});
test('snapshot failure does not send without context; stop restores draft; fresh activation has no history',async()=>{
  let lost=true;const wait=defer();const transport={snapshot:async()=>{if(lost)throw Error('denied');return '';},ask:()=>wait.promise};let store=createEphemeralStore(transport);let rec=store.open(main);await turn();assert.equal(rec.getSnapshot().contextFailed,true);await rec.send('never sent');assert.equal(rec.getSnapshot().messages.length,0);store.dispose();lost=false;store=createEphemeralStore(transport);rec=store.open(main);await turn();const done=rec.send('hello');rec.setDraft('new while busy');rec.stop();assert.equal(rec.getSnapshot().draft,'hello');wait.resolve('old');await done;assert.equal(rec.getSnapshot().messages.length,0);store.dispose();
});
test('reply failure restores the submitted question and does not include failed turn in next request',async()=>{
  let first=true;const store=createEphemeralStore({snapshot:async()=>'text',ask:async(_s,_c,items)=>{if(first){first=false;throw Error('offline');}assert.equal(items.length,1);return 'ok';}});
  const rec=store.open(main);await turn();const request=rec.send('original');rec.setDraft('while busy');await request;
  assert.equal(rec.getSnapshot().draft,'original');assert.equal(rec.getSnapshot().messages.length,0);assert.equal(rec.getSnapshot().error,'offline');await rec.send(rec.getSnapshot().draft);assert.equal(rec.getSnapshot().messages.length,2);store.dispose();
});
test('API rejects arbitrary fields, injected tools and dangling assistant turns without calling model',async()=>{
  const f=host();for(const payload of [{sessionId:main,context:'',messages:[msg('user','x')],tools:['shell']},{sessionId:main,context:'',messages:[msg('assistant','oops')]},{sessionId:main,context:'a'.repeat(25000),messages:[msg('user','x')]}]){const r=await f.call('api/temp-side-chat/ask',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)});assert.equal(r.status,400);assert.equal(r.headers.get('cache-control'),'no-store');}
  assert.equal(f.llmCalls.length,0);f.destroy();
});
test('history, question and main-context limits are enforced',()=>{
  const m=[];for(let i=0;i<50;i++)m.push({role:'user',content:'q'.repeat(3900)},{role:'assistant',content:'a'.repeat(16000)});m.push({role:'user',content:'latest'});const sent=recentForRequest(m);assert.equal(sent.at(-1).text,'latest');assert.ok(sent.reduce((n,m)=>n+m.text.length,0)<=48000);assert.equal(sent[0].role,'user');assert.ok(sent.length<=25);
  assert.ok(captureContext({events:Array.from({length:100},()=>user('a'.repeat(50000)))}).length<=24000);
});
test('built client uses exact DSH hooks; collapse/reveal keeps chat, last close forgets and reopens fresh',async()=>{
 let plugin,handler,tabType,source=main,reads=0;const slots=new Map(),tabs=[],disposers=[];
 const ctx={locale:{register:()=>()=>{},bind:()=>k=>k},effect:fn=>{const d=fn();disposers.push(d);return d;},slots:{inject:(_key,fn)=>fn(),register:spec=>{slots.set(spec.name,spec);return ()=>{};}},sidebarRightTabs:{register:def=>{tabType=def;return ()=>{};}},sidebarRight:{mounted:{getSnapshot:()=>source},registerCloseHandler:(_kind,fn)=>{handler=fn;return ()=>{};},tabsIn:()=>tabs,openResource:(address,opt)=>{if(!tabs.length)tabs.push({id:'first',kind:opt.kind,contentId:address});}}};
 const code=await readFile(new URL('client.js',import.meta.url),'utf8');vm.runInNewContext(code,{window:{__ModuleLoader__:{load:def=>{plugin=def.factory(n=>{assert.equal(n,'react');return {};});}}},AbortController, fetch:async(path,init)=>{assert.equal(path,'api/temp-side-chat/snapshot');assert.equal(JSON.parse(init.body).sessionId,main);reads++;return Response.json({context:'source words'});}});
 plugin.apply(ctx);const open=slots.get('conversation.session.header.utilities').inject(main).openTemp;open();open();await turn();assert.equal(reads,1);assert.equal(tabs[0].contentId.includes(main),false);assert.ok(tabType.canOpen(tabs[0].contentId));
 source='other';open();await turn();assert.equal(reads,1);source=main;open();await turn();assert.equal(reads,1);
 tabs.push({...tabs[0],id:'copy'});handler(main,tabs[1]);tabs.pop();open();await turn();assert.equal(reads,1);
 handler(main,tabs[0]);tabs.pop();open();await turn();assert.equal(reads,2);disposers.reverse().forEach(d=>d?.());
});
