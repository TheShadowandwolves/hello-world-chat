import { useState, type FormEvent } from 'react';
import type { InviteResult } from '../lib/types';
import { api } from '../lib/api';
import { useHwc } from '../state/HwcContext';
import { Button, Field, Icon, ErrorNotice } from './ui';
export function InviteForm() { const { data, toast, refresh } = useHwc(), [category, setCategory] = useState('Friends'), [hours, setHours] = useState('24'), [result, setResult] = useState<InviteResult | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState(''); const categories = [...new Set(['Family', 'Friends', 'Other', ...data.contacts.map(c => c.category)])]; async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); setError(''); try {
    setResult(await api<InviteResult>('/api/invites', { category, expiresHours: Number(hours) }));
    await refresh();
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not create invitation.');
}
finally {
    setBusy(false);
} } async function copy() { if (!result)
    return; try {
    await navigator.clipboard.writeText(result.url);
    toast('Invitation copied. Send it to your person.');
}
catch {
    setError('Copy the invitation from the link field below.');
} } return result ? <div className="invite-result"><div className="qr-code" dangerouslySetInnerHTML={{ __html: result.svg }}/><span className="chip">{result.category} · one use</span><p>A quick scan. A familiar face.<br />Expires {new Date(result.expires).toLocaleString()}.</p><Field label="Invitation link"><input readOnly value={result.url} onFocus={e => e.target.select()}/></Field><Button onClick={() => void copy()}><Icon name="copy"/>Copy invitation</Button>{error && <ErrorNotice message={error}/>}<p className="muted small">Localhost links open on this computer. For another device, configure a reachable origin as described in the README. Accepting an invite connects you; it never joins a group or grants adult access.</p></div> : <form className="form-stack" onSubmit={e => void submit(e)}><p>Choose where this person belongs in your world. They’ll choose their own circle for you when they accept.</p><Field label="Add them to my circle"><select value={category} onChange={e => setCategory(e.target.value)}>{categories.map(c => <option key={c}>{c}</option>)}</select></Field><Field label="Invitation expires after"><select value={hours} onChange={e => setHours(e.target.value)}><option value="1">1 hour</option><option value="24">24 hours</option><option value="168">7 days</option></select></Field><div className="notice"><Icon name="lock"/><p>Single use. Only your name and permitted profile details appear before acceptance. Revoke it any time in Connections.</p></div>{error && <ErrorNotice message={error}/>}<Button disabled={busy}><Icon name="qr"/>{busy ? 'Creating invitation…' : 'Create invitation'}</Button></form>; }
