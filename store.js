// Page-local lifetime only. Nothing here is a Session, browser storage item or URL parameter.
export function createEphemeralStore(transport) {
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
