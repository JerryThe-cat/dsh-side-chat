// Bound visible text only. Always keep the latest question, and add prior complete pairs.
export function recentForRequest(messages) {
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
export function createTransport(t, fetcher=globalThis.fetch.bind(globalThis)) {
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
