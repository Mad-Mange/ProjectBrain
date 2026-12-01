import {useState} from 'react';
import {api,label,type QueueItem} from './api';
import KnowledgeCard from './KnowledgeCard';
type Decision={action:string;decided:{recommendationId:string;knowledgeId:number}[];skipped:{recommendationId:string;reason:string}[]};
type Props={items:QueueItem[];onOpen:(id:number)=>void;onChanged:()=>void;onNotice:(message:string)=>void};
const verdict:Record<string,string>={approve:'Approve',reject:'Reject',deprecate:'Deprecate',needs_human:'Needs your judgement'};
export default function ReviewQueue({items,onOpen,onChanged,onNotice}:Props){
  const [chosen,setChosen]=useState<string[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const ready=items.flatMap(i=>i.recommendation&&i.recommendation.recommendation!=='needs_human'?[i.recommendation.id]:[]);
  const live=chosen.filter(id=>items.some(i=>i.recommendation?.id===id));
  const toggle=(id:string)=>setChosen(live.includes(id)?live.filter(x=>x!==id):[...live,id]);
  async function decide(action:'confirm'|'dismiss'){
    setBusy(true);setError('');
    try{
      const result=await api<Decision>('/knowledge/review-recommendations/decide','POST',{action,recommendationIds:live});
      const skipped=result.skipped.length?' · '+result.skipped.length+' skipped ('+[...new Set(result.skipped.map(s=>label(s.reason)))].join(', ')+')':'';
      onNotice((action==='confirm'?'Confirmed ':'Dismissed ')+result.decided.length+' recommendation'+(result.decided.length===1?'':'s')+skipped);
      setChosen([]);onChanged();
    }catch(e){setError((e as Error).message);}finally{setBusy(false);}
  }
  return <>
    {items.some(i=>i.recommendation)&&<div className="panel recommendation-bar"><div><strong>Agent pre-review</strong><p className="muted">Recommendations are advisory. Confirming applies your review decision through the normal audit trail. It never sets validation or Tested & Works.</p></div><div className="detail-actions"><label className="check"><input type="checkbox" checked={ready.length>0&&ready.every(id=>live.includes(id))} disabled={!ready.length||busy} onChange={e=>setChosen(e.target.checked?ready:[])}/>Select all ready ({ready.length})</label><button disabled={!live.length||busy} onClick={()=>void decide('confirm')}>Confirm selected ({live.length})</button><button className="secondary" disabled={!live.length||busy} onClick={()=>void decide('dismiss')}>Dismiss selected</button></div>{error&&<p role="alert" className="error">{error}</p>}</div>}
    <div className="card-grid">{items.map(item=><KnowledgeCard key={item.id} item={item} onOpen={onOpen}>
      <p className="queue-meta">{(item.queueReasons??[]).map(label).join(' · ')||'In queue'}{item.proposedBy&&' · proposed by '+item.proposedBy}</p>
      {item.recommendation?<section className={'recommendation '+item.recommendation.recommendation}><label className="check"><input type="checkbox" aria-label={'Select recommendation for '+item.title} checked={live.includes(item.recommendation.id)} disabled={busy} onChange={()=>toggle(item.recommendation!.id)}/><span>Agent recommends: <strong>{verdict[item.recommendation.recommendation]??item.recommendation.recommendation}</strong></span></label><p>{item.recommendation.reason}</p>{item.recommendation.checks.length>0&&<ul>{item.recommendation.checks.map((c,i)=><li key={i}>{c}</li>)}</ul>}</section>:<p className="queue-meta muted">No agent recommendation yet.</p>}
    </KnowledgeCard>)}</div>
  </>;
}
