import { useEffect,useState } from 'react';
import type { Poll } from '../lib/types';
import { api } from '../lib/api';
import { useHwc } from '../state/HwcContext';
import { Icon } from './ui';
export function PollView({ poll }: {
    poll: Poll;
}) { const { refresh, toast } = useHwc(), [busy, setBusy] = useState(false),[now,setNow]=useState(()=>Date.now());useEffect(()=>{if(!poll.closesAt)return;const remaining=Date.parse(poll.closesAt)-Date.now();if(remaining<=0)return;const timer=setTimeout(()=>setNow(Date.now()),Math.min(remaining+50,2147483647));return()=>clearTimeout(timer);},[poll.closesAt,now]); const total = poll.options.reduce((sum, o) => sum + o.count, 0), closed = poll.closed || Boolean(poll.closesAt && new Date(poll.closesAt).getTime() <= now); async function vote(optionId: string) { setBusy(true); try {
    await api(`/api/polls/${poll.id}/vote`, { optionId });
    await refresh();
}
catch (e) {
    toast(e instanceof Error ? e.message : 'Your vote could not be saved.');
}
finally {
    setBusy(false);
} } return <section className="poll"><div className="poll-heading"><Icon name="poll" size={18}/><strong>{poll.question}</strong></div>{poll.options.map(o => { const percent = total ? Math.round(o.count / total * 100) : 0; return <button type="button" key={o.id} className={`poll-option ${poll.voted === o.id ? 'selected' : ''}`} onClick={() => void vote(o.id)} disabled={busy || closed} aria-pressed={poll.voted === o.id}><span className="poll-progress" style={{ width: poll.voted || closed ? `${percent}%` : '0' }}/><span>{poll.voted === o.id && <Icon name="check" size={16}/>} {o.label}</span>{(poll.voted || closed) && <span>{percent}%</span>}</button>; })}<p className="poll-caption">{total} {total === 1 ? 'vote' : 'votes'} <span>·</span> {closed ? 'Voting closed' : poll.closesAt ? `Closes ${new Date(poll.closesAt).toLocaleString()}` : poll.voted ? 'You can change your vote' : 'Everyone gets a say'}</p></section>; }
