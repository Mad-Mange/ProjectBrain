import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import ReviewQueue from './ReviewQueue';
import {setToken,type QueueItem} from './api';
beforeEach(()=>setToken('synthetic-test-token'));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const item=(id:number,recommendation:QueueItem['recommendation']):QueueItem=>({id,title:'Item '+id,summary:'Synthetic summary',kind:'best_practice',reviewStatus:'proposed',validationStatus:'untested',intentFlag:'none',confidence:'low',needsReview:false,isVerified:false,contentVersion:1,projectId:null,tags:[],evidence:[],proposedBy:'agent',queueReasons:['proposed'],recommendation});
it('confirms only ready recommendations in one batch and reports skipped ones',async()=>{
  const fetch=vi.fn().mockResolvedValue({ok:true,json:async()=>({action:'confirm',decided:[{recommendationId:'r1',knowledgeId:1}],skipped:[{recommendationId:'r2',reason:'outdated'}]})});vi.stubGlobal('fetch',fetch);
  const changed=vi.fn();const notice=vi.fn();
  render(<ReviewQueue items={[item(1,{id:'r1',recommendation:'approve',reason:'<img src=x onerror=alert(1)>',checks:['Evidence matches'],submittedBy:'agent',createdUtc:''}),item(2,{id:'r2',recommendation:'reject',reason:'Duplicate',checks:[],submittedBy:'agent',createdUtc:''}),item(3,{id:'r3',recommendation:'needs_human',reason:'Claims a test result',checks:[],submittedBy:'agent',createdUtc:''}),item(4,null)]} onOpen={vi.fn()} onChanged={changed} onNotice={notice}/>);
  expect(document.querySelector('img')).toBeNull();expect(screen.getByText('No agent recommendation yet.')).toBeInTheDocument();
  fireEvent.click(screen.getByLabelText(/Select all ready \(2\)/));
  fireEvent.click(screen.getByText('Confirm selected (2)'));
  await waitFor(()=>expect(changed).toHaveBeenCalled());
  expect(fetch.mock.calls[0][0]).toBe('/api/v1/knowledge/review-recommendations/decide');
  expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({action:'confirm',recommendationIds:['r1','r2']});
  expect(notice).toHaveBeenCalledWith('Confirmed 1 recommendation · 1 skipped (Outdated)');
});
it('shows no batch actions when no item has a recommendation',()=>{
  render(<ReviewQueue items={[item(1,null)]} onOpen={vi.fn()} onChanged={vi.fn()} onNotice={vi.fn()}/>);
  expect(screen.queryByText(/Confirm selected/)).toBeNull();
});
it('splits a large confirmation into batches of fifty',async()=>{
  const fetch=vi.fn().mockImplementation(async(_url:string,init:RequestInit)=>({ok:true,json:async()=>({action:'confirm',decided:JSON.parse(String(init.body)).recommendationIds.map((id:string)=>({recommendationId:id,knowledgeId:1})),skipped:[]})}));vi.stubGlobal('fetch',fetch);
  const notice=vi.fn();
  render(<ReviewQueue items={Array.from({length:60},(_,i)=>item(i+1,{id:'r'+(i+1),recommendation:'approve' as const,reason:'Checked',checks:[],submittedBy:'agent',createdUtc:''}))} onOpen={vi.fn()} onChanged={vi.fn()} onNotice={notice}/>);
  fireEvent.click(screen.getByLabelText(/Select all ready \(60\)/));fireEvent.click(screen.getByText('Confirm selected (60)'));
  await waitFor(()=>expect(notice).toHaveBeenCalledWith('Confirmed 60 recommendations'));
  expect(fetch.mock.calls.map(c=>JSON.parse(c[1].body).recommendationIds.length)).toEqual([50,10]);
});
it('shows when the rule will act and what it already decided',()=>{
  render(<ReviewQueue items={[item(1,{id:'r1',recommendation:'approve',reason:'Checked',checks:[],submittedBy:'agent',createdUtc:'',autoApplyAfterUtc:'2026-12-04T12:00:00Z'})]} autoReviewed={[{...item(2,null),reviewStatus:'approved',reviewedBy:'policy',decidedUtc:'2026-12-03T12:00:00Z'}]} onOpen={vi.fn()} onChanged={vi.fn()} onNotice={vi.fn()}/>);
  expect(screen.getByText(/Your rule applies this after/)).toBeInTheDocument();expect(screen.getByText('Decided by your rule')).toBeInTheDocument();expect(screen.getByText('By your rule, not read by you')).toBeInTheDocument();
});
