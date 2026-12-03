import {render,screen,fireEvent,waitFor,cleanup} from '@testing-library/react';
import {afterEach,beforeEach,expect,it,vi} from 'vitest';
import AutoReviewSettings from './AutoReviewSettings';
import {setToken} from './api';
beforeEach(()=>setToken('synthetic-test-token'));
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const off={enabled:false,kinds:[],recommendations:[],requireEvidence:true,delayHours:24,maxPerDay:10,enabledUtc:null,contentVersion:1};
it('starts off, requires a source by default and saves only what was chosen',async()=>{
  const fetch=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>off}).mockImplementationOnce(async(_url:string,init:RequestInit)=>({ok:true,json:async()=>({...JSON.parse(String(init.body)),contentVersion:2})}));vi.stubGlobal('fetch',fetch);
  render(<AutoReviewSettings/>);
  const on=await screen.findByLabelText('Turn on automatic review') as HTMLInputElement;
  expect(on.checked).toBe(false);expect((screen.getByLabelText('Approve only with an up-to-date source') as HTMLInputElement).checked).toBe(true);expect(screen.queryByLabelText('Project profile')).toBeNull();
  fireEvent.click(on);fireEvent.click(screen.getByLabelText('Lesson learned'));fireEvent.click(screen.getByLabelText('Reject'));fireEvent.click(screen.getByText('Save automatic review'));
  await waitFor(()=>expect(screen.getByRole('status')).toHaveTextContent('Automatic review is on'));
  expect(fetch.mock.calls[1][0]).toBe('/api/v1/settings/auto-review');
  expect(JSON.parse(fetch.mock.calls[1][1].body)).toEqual({...off,enabled:true,kinds:['lesson_learned'],recommendations:['reject']});
});
