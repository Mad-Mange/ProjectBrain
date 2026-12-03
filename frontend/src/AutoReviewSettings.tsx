import {useEffect,useState} from 'react';
import {api,label,type AutoReview} from './api';
const kinds=['lesson_learned','best_practice','reusable_solution','idea'];
const recommendations=['approve','reject','deprecate'];
export default function AutoReviewSettings(){
  const [rule,setRule]=useState<AutoReview|null>(null);const [error,setError]=useState('');const [message,setMessage]=useState('');const [busy,setBusy]=useState(false);
  useEffect(()=>{void api<AutoReview>('/settings/auto-review').then(setRule).catch(e=>setError((e as Error).message));},[]);
  if(!rule)return error?<p className="error" role="alert">{error}</p>:null;
  const toggle=(list:string[],value:string)=>list.includes(value)?list.filter(v=>v!==value):[...list,value];
  async function save(){
    setError('');setMessage('');setBusy(true);
    try{const saved=await api<AutoReview>('/settings/auto-review','PATCH',rule);setRule(saved);setMessage(saved.enabled?'Automatic review is on. It only acts on recommendations made from now on.':'Automatic review is off. Every decision waits for you.');}
    catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <form className="panel form-stack" onSubmit={e=>{e.preventDefault();void save();}}><h2>Automatic review</h2>
    <p>Let ProjectBrain apply an agent's recommendation after a waiting time, so you don't have to confirm it. You can decide or dismiss it first in Review Queue.</p>
    {error&&<p className="error" role="alert">{error}</p>}{message&&<p className="notice" role="status">{message}</p>}
    <label className="check"><input type="checkbox" checked={rule.enabled} onChange={e=>setRule({...rule,enabled:e.target.checked})}/> Turn on automatic review</label>
    <fieldset><legend>For these types</legend>{kinds.map(k=><label className="check" key={k}><input type="checkbox" checked={rule.kinds.includes(k)} onChange={()=>setRule({...rule,kinds:toggle(rule.kinds,k)})}/> {label(k)}</label>)}</fieldset>
    <fieldset><legend>Apply these recommendations</legend>{recommendations.map(r=><label className="check" key={r}><input type="checkbox" checked={rule.recommendations.includes(r)} onChange={()=>setRule({...rule,recommendations:toggle(rule.recommendations,r)})}/> {label(r)}</label>)}</fieldset>
    <label className="check"><input type="checkbox" checked={rule.requireEvidence} onChange={e=>setRule({...rule,requireEvidence:e.target.checked})}/> Approve only with an up-to-date source</label>
    <div className="form-grid"><label>Waiting time (hours)<input type="number" min={1} max={168} value={rule.delayHours} onChange={e=>setRule({...rule,delayHours:Number(e.target.value)})}/></label><label>At most per day<input type="number" min={1} max={50} value={rule.maxPerDay} onChange={e=>setRule({...rule,maxPerDay:Number(e.target.value)})}/></label></div>
    <button disabled={busy}>Save automatic review</button>
    <p className="muted">Items approved this way are marked as not read by you and can never become Tested & Works until you approve them yourself. Agents share one credential, so ProjectBrain cannot prove that a different agent made the recommendation.</p>
  </form>;
}
