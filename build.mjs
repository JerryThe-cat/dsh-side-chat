import { readFile,writeFile } from 'node:fs/promises';
const base=import.meta.url;
const modules=await Promise.all(['store.js','transport.js','ui.js'].map(async file=>{
  const js=(await readFile(new URL(file,base),'utf8')).replace(/^export function /gm,'function ');
  if(/^(export|import) /m.test(js)) throw new Error('Unexpected module linkage in '+file);
  return js;
}));
const bundle=`// Generated with node build.mjs. DSH supplies its own React singleton.\nwindow.__ModuleLoader__.load({id:'@local/dsh-temp-side-chat',factory(require){\n'use strict'; const React=require('react'), h=React.createElement;\n${modules.join('\n')}\nreturn {inject:['locale','slots','sidebarRight','sidebarRightTabs'],apply(ctx){
 const ns='local-temp-side-chat.network';
 ctx.effect(()=>ctx.locale.register(ns,{zh:{network:'连接失败，请检查网络再试。',access:'当前账号不能使用临时侧聊，请确认已登录且具有所有者权限。',missing:'主会话不可用。',limit:'请求较多，请稍后再试。',requestFailed:'侧聊请求失败',emptyReply:'没有收到文字回复。',tooLong:'问题不能超过 4000 字符。'},en:{network:'Connection failed; check your connection and retry.',access:'An authenticated owner connection is required.',missing:'Main session unavailable.',limit:'Too many requests; try again shortly.',requestFailed:'Side-chat request failed',emptyReply:'No text returned.',tooLong:'Questions are limited to 4,000 characters.'}}),'temp-chat: network text');
 const store=createEphemeralStore(createTransport(ctx.locale.bind(ns)));
 ctx.effect(()=>()=>store.dispose(),'temp-chat: dispose all page state'); installUI(ctx,store);
}};}});\n`;
await writeFile(new URL('client.js',base),bundle);
