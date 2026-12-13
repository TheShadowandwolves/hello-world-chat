import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { Audience, Post } from '../../lib/types';
import { api, uploadMedia } from '../../lib/api';
import { useHwc } from '../../state/HwcContext';
import { Avatar, Button, Field, Icon, ErrorNotice } from '../../components/ui';
export function PostComposer({ post, initialPoll = false }: {
    post?: Post;
    initialPoll?: boolean;
}) { const { data, refresh, close, toast } = useHwc(), [body, setBody] = useState(post?.body || ''), [selection, setSelection] = useState('connections'), [people, setPeople] = useState<string[]>([]), [adult, setAdult] = useState(false), [files, setFiles] = useState<File[]>([]), [poll, setPoll] = useState(initialPoll), [question, setQuestion] = useState(''), [options, setOptions] = useState(['', '']), [deadline, setDeadline] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false), [progress, setProgress] = useState(''), [submittedAudience,setSubmittedAudience] = useState(''); const categories = [...new Set(data.contacts.map(c => c.category))];
const [previews,setPreviews] = useState<{file:File;url:string}[]>([]);
const committed = useRef(false), mounted = useRef(true), uploaded = useRef(new Map<File,{id:string;adult:boolean}>());
useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
useEffect(()=>{const next=files.map(file=>({file,url:URL.createObjectURL(file)}));setPreviews(next);return()=>next.forEach(preview=>URL.revokeObjectURL(preview.url));},[files]);
const audience: Audience = selection.startsWith('circle:') ? { type: 'category', category: selection.slice(7) } : selection.startsWith('group:') ? { type: 'group', groupId: selection.slice(6) } : selection === 'people' ? { type: 'people', ids: people } : { type: selection === 'self' ? 'self' : 'connections' }; const recipients = data.contacts.filter(c => audience.type === 'connections' || audience.type === 'category' && c.category === audience.category || audience.type === 'people' && audience.ids.includes(c.id) || audience.type === 'group' && data.groups.find(g => g.id === audience.groupId)?.members.some(m => m.id === c.id));
const audienceName=audience.type==='self'?'Only me':audience.type==='category'?audience.category:audience.type==='people'?`${people.length} selected people`:audience.type==='group'?data.groups.find(group=>group.id===audience.groupId)?.name||'Selected group':'All my connections';
async function submit(e: FormEvent) { e.preventDefault(); if(busy||committed.current)return;setError(''); if (!body.trim() && !files.length && !poll && !post?.media && !post?.mediaItems.length && !post?.poll) {
    setError('Add a thought, a photo, a video or a poll.');
    return;
} if (!post && audience.type === 'people' && !people.length) {
    setError('Choose at least one person.');
    return;
} if (poll && (!question.trim() || options.filter(o => o.trim()).length < 2)) {
    setError('Your poll needs a question and at least two options.');
    return;
} setSubmittedAudience(post?'Original audience and rating':`${audienceName}${adult?' · eligible opted-in adults only':''}`);setBusy(true); try {
    if (post) {
        await api(`/api/posts/${post.id}/edit`, { body });
    }
    else {
        const mediaIds = [];
        for (let i = 0; i < files.length; i++) {
            setProgress(`Uploading ${i + 1} of ${files.length}…`);
            const file=files[i],existing=uploaded.current.get(file);
            if(existing&&existing.adult===adult)mediaIds.push(existing.id);
            else{const media=await uploadMedia(file,adult);uploaded.current.set(file,{id:media.id,adult});mediaIds.push(media.id);}
        }
        setProgress('Sharing your moment…');
        await api('/api/posts', { body, audience, adult, mediaIds, poll: poll ? { question, options: options.filter(o => o.trim()), ...(deadline ? { closesAt: new Date(deadline).toISOString() } : {}) } : undefined });
    }
    committed.current=true;
    if(mounted.current)close();
    toast(post ? 'Your moment is updated.' : 'A little moment, shared.');
    void refresh().catch(()=>toast('Your moment was saved. Refresh your feed to see the latest updates.'));
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Your moment could not be shared.');
}
finally {
    setBusy(false);
    setProgress('');
} } return <form className="form-stack post-composer" onSubmit={e => void submit(e)}><div className="composer-person"><Avatar person={data.user}/><span><strong>{data.user.name}</strong><small>Your moment. Your people.</small></span></div><fieldset className="composer-fields" disabled={busy||committed.current}><legend className="sr-only">Moment details</legend><label className="sr-only" htmlFor="post-body">Your update</label><textarea id="post-body" value={body} onChange={e => setBody(e.target.value)} maxLength={4000} placeholder="The big news, a tiny update, or just a hello…" rows={5}/>{!post && <><div className="composer-tools"><label className="button button-secondary file-button"><Icon name="photo"/>Photo / video<input type="file" multiple accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" className="sr-only" onChange={e => { const selected = Array.from(e.target.files || []); if (files.length + selected.length > 8) {
    setError('Choose up to eight photos or videos.');
    return;
} if (selected.some(f => f.size > 25 * 1024 * 1024)) {
    setError('Each file needs to be smaller than 25 MB.');
    return;
} setFiles([...files, ...selected]); e.target.value = ''; }}/></label><Button variant={poll ? 'primary' : 'secondary'} type="button" onClick={() => setPoll(!poll)} aria-pressed={poll}><Icon name="poll"/>Poll</Button></div>{previews.length > 0 && <div className="upload-previews">{previews.map(({ file, url }, i) => <div className="upload-preview" key={`${file.name}-${i}`}>{file.type.startsWith('video/') ? <video src={url} preload="metadata"/> : <img src={url} alt={file.name}/>}<button type="button" className="icon-button" aria-label={`Remove ${file.name}`} onClick={() => setFiles(files.filter((_, index) => index !== i))}><Icon name="close" size={16}/></button><small>{file.name}</small></div>)}</div>}{poll && <div className="poll-builder"><Field label="Ask your people"><input value={question} maxLength={160} onChange={e => setQuestion(e.target.value)} placeholder="What’s everyone thinking?"/></Field>{options.map((value, i) => <input key={i} aria-label={`Poll option ${i + 1}`} value={value} maxLength={80} placeholder={`Option ${i + 1}`} onChange={e => setOptions(options.map((o, index) => index === i ? e.target.value : o))}/>)}{options.length < 6 && <Button variant="ghost" type="button" onClick={() => setOptions([...options, ''])}><Icon name="plus" size={16}/>Add an option</Button>}<Field label="Voting deadline (optional)"><input type="datetime-local" value={deadline} onChange={e => setDeadline(e.target.value)}/></Field></div>}<Field label="Who’s this moment for?"><select value={selection} onChange={e => setSelection(e.target.value)}><option value="connections">All my connections</option>{categories.map(c => <option key={c} value={`circle:${c}`}>{c} only</option>)}<option value="people">Choose specific people</option>{data.groups.map(g => <option key={g.id} value={`group:${g.id}`}>{g.name} · group</option>)}<option value="self">Only me</option></select></Field>{selection === 'people' && <div className="recipient-picker">{data.contacts.map(p => <label key={p.id}><input type="checkbox" checked={people.includes(p.id)} onChange={e => setPeople(e.target.checked ? [...people, p.id] : people.filter(id => id !== p.id))}/><Avatar person={p} size="sm"/>{p.name}</label>)}</div>}<div className="audience-preview"><Icon name="lock" size={18}/><div><strong>{audience.type === 'self' ? 'Just you. Your own little moment.' : adult ? 'Eligible opted-in adults in this audience only' : `${recipients.length} connected ${recipients.length === 1 ? 'person' : 'people'}, plus you`}</strong><p>{audience.type === 'self' ? 'This post stays in your personal space.' : adult ? 'Minors and unverified accounts cannot see this, even if they belong to the selected audience.' : recipients.length ? recipients.slice(0, 4).map(p => p.name.split(' ')[0]).join(', ') + (recipients.length > 4 ? ` and ${recipients.length - 4} more` : '') : 'No connections in this audience yet.'}</p></div></div><Field label="Content rating"><select value={adult ? 'adult' : 'all'} onChange={e => setAdult(e.target.value === 'adult')}><option value="all">Suitable for all eligible ages</option><option value="adult" disabled={!data.user.adultEnabled}>18+ · verified and opted-in adults only{!data.user.adultEnabled ? ' (unavailable)' : ''}</option></select></Field></>}{post && <p className="notice">Editing keeps the original audience and content rating. Your photos, polls and conversations stay linked.</p>}</fieldset>{busy&&<div className="notice" role="status"><Icon name="lock"/><p>{progress||"Saving your moment…"}<br/><strong>{submittedAudience}</strong></p></div>}{error && <ErrorNotice message={error}/>}<div className="form-actions"><Button variant="ghost" type="button" disabled={busy} onClick={close}>Not now</Button><Button disabled={busy||committed.current}>{busy ? progress || 'Saving…' : post ? 'Save changes' : 'Share moment'}<Icon name="arrow" size={18}/></Button></div></form>; }
