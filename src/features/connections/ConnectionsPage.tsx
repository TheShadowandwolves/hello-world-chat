import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../../lib/api';
import type { Contact, Invitation } from '../../lib/types';
import { useHwc } from '../../state/HwcContext';
import { InviteForm } from '../../components/InviteForm';
import { Avatar, Button, EmptyState, ErrorNotice, Field, Icon, PageHeading } from '../../components/ui';
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const inviteDate = (value: string | number) => new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(value));
function useDialogActivity() {
    const active = useRef(true);
    useEffect(()=>{active.current=true;return()=>{active.current=false;};},[]);
    return active;
}
function CircleForm({ contact, circles }: {
    contact: Contact;
    circles: string[];
}) {
    const { data, refresh, close, toast } = useHwc();
    const active = useDialogActivity();
    const [selection, setSelection] = useState(contact.category);
    const [customMode, setCustomMode] = useState(false);
    const [custom, setCustom] = useState('');
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const category = customMode ? custom.trim() : selection;
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setPending(true);
        setError('');
        try {
            if (!category || category.length > 30)
                throw new Error('Choose a circle name between 1 and 30 characters.');
            await api(`/api/contacts/${encodeURIComponent(contact.id)}`, { category });
            await refresh();
            if(active.current)close();
            toast(`${contact.name} is in ${category}.`);
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPending(false);
        }
    }
    if (!data.contacts.some(person=>person.id===contact.id)) return <div className="settings-section"><p>This connection is no longer available.</p><Button onClick={close}>Close</Button></div>;
    return <form onSubmit={event => void submit(event)} className="settings-section">
    <p className="muted">Your circles are private sharing audiences. Moving someone can change which past circle posts they can see.</p>
    <Field label="Circle"><select value={customMode?'':selection} onChange={event => {setCustomMode(event.target.value==='');if(event.target.value)setSelection(event.target.value);}} disabled={pending}>
      {circles.map(circle => <option key={circle} value={circle}>{circle}</option>)}
      <option value="">Create a custom circle</option>
    </select></Field>
    {customMode && <Field label="Custom circle name"><input value={custom} onChange={event => setCustom(event.target.value)} maxLength={30} required autoFocus disabled={pending} placeholder="For example, Neighbours"/></Field>}
    {error && <ErrorNotice message={error}/>}
    <div className="form-actions"><Button type="button" variant="secondary" onClick={close} disabled={pending}>Cancel</Button><Button type="submit" disabled={pending}>{pending ? 'Saving…' : 'Save circle'}</Button></div>
  </form>;
}
function ConnectionConfirmation({ contact, action }: {
    contact: Contact;
    action: 'remove' | 'block';
}) {
    const { data, refresh, close, toast } = useHwc();
    const active = useDialogActivity();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const removing = action === 'remove';
    async function confirm() {
        setPending(true);
        setError('');
        try {
            await api(removing ? `/api/contacts/${encodeURIComponent(contact.id)}/remove` : '/api/blocks', removing ? {} : { target: contact.id });
            await refresh();
            if(active.current)close();
            toast(removing ? 'Connection removed.' : 'Person blocked.');
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPending(false);
        }
    }
    const current = data.contacts.find(person=>person.id===contact.id);
    if (!current) return <div className="settings-section"><p>This connection is no longer available.</p><Button onClick={close}>Close</Button></div>;
    return <div className="settings-section">
    <div className="person-row"><Avatar person={current} size="md"/><strong>{current.name}</strong></div>
    <p>{removing ? 'This removes your connection on both sides and access to connection-based posts and their conversations.' : 'This stops private chat access and hides this person’s posts and messages from you.'}</p>
    <p className="muted">{removing ? 'Existing group membership stays in place. Group conversations keep their own membership rules. You can connect again using a new invitation.' : 'Shared group membership stays in place. You can unblock them in Profile & settings.'}</p>
    {error && <ErrorNotice message={error}/>}
    <div className="form-actions"><Button variant="secondary" onClick={close} disabled={pending}>{removing ? 'Keep connection' : 'Cancel'}</Button><Button variant="danger" onClick={() => void confirm()} disabled={pending}>{pending ? 'Saving…' : removing ? 'Remove connection' : 'Block person'}</Button></div>
  </div>;
}
function ConnectionActions({contactId}:{contactId:string}) {
    const {data,open,close} = useHwc();
    const contact = data.contacts.find(person=>person.id===contactId);
    if (!contact) return <div className="settings-section"><p>This connection is no longer available.</p><Button onClick={close}>Close</Button></div>;
    const circles = [...new Set(['Family','Friends','Other',...data.contacts.map(person=>person.category)])];
    return <div className="settings-section">
      <div className="person-row"><Avatar person={contact} size="md"/><div><strong>{contact.name}</strong><p className="muted">{contact.category}</p></div></div>
      <Link className="button button-secondary" to={`/profile/${encodeURIComponent(contact.id)}`} onClick={close}>View profile</Link>
      <Button variant="secondary" onClick={()=>open('Choose a circle',<CircleForm contact={contact} circles={circles}/>)}>Move to another circle</Button>
      <Button variant="danger" onClick={()=>open('Remove this connection?',<ConnectionConfirmation contact={contact} action="remove"/>)}>Remove connection</Button>
      <Button variant="danger" onClick={()=>open('Block this person?',<ConnectionConfirmation contact={contact} action="block"/>)}>Block person</Button>
    </div>;
}
export function ConnectionsPage() {
    const { data, refresh, toast, open, revision } = useHwc();
    const navigate = useNavigate();
    const [filter, setFilter] = useState<string|null>(null);
    const [query, setQuery] = useState('');
    const [pendingChat, setPendingChat] = useState<string | null>(null);
    const [invites, setInvites] = useState<Invitation[]>([]);
    const [invitesLoading, setInvitesLoading] = useState(true);
    const [inviteError, setInviteError] = useState('');
    const [pendingInvite, setPendingInvite] = useState<string | null>(null);
    const [error, setError] = useState('');
    const inviteRequest = useRef(0);
    const circles = [...new Set(['Family', 'Friends', 'Other', ...data.contacts.map(person => person.category)])];
    const contacts = data.contacts.filter(person => (filter === null || person.category === filter) && `${person.name} ${person.bio} ${person.category}`.toLowerCase().includes(query.trim().toLowerCase()));
    const loadInvites = useCallback(async () => {
        const request = ++inviteRequest.current;
        setInviteError('');
        try {
            const result = await api<{
                invites: Invitation[];
            }>('/api/invites');
            if(request===inviteRequest.current)setInvites(result.invites);
        }
        catch (error) {
            if(request===inviteRequest.current)setInviteError(messageOf(error));
        }
        finally {
            if(request===inviteRequest.current)setInvitesLoading(false);
        }
    }, []);
    const invalidateInvites = useCallback(() => {inviteRequest.current++;}, []);
    useEffect(() => { void loadInvites();return invalidateInvites; }, [loadInvites, invalidateInvites, revision]);
    async function startChat(contact: Contact) {
        setPendingChat(contact.id);
        setError('');
        try {
            const chat = await api<{
                id: string;
            }>('/api/chats', { kind: 'private', members: [contact.id] });
            await refresh();
            navigate(`/chats/${encodeURIComponent(chat.id)}`);
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPendingChat(null);
        }
    }
    async function revoke(invite: Invitation) {
        setPendingInvite(invite.id);
        setInviteError('');
        try {
            await api(`/api/invites/${encodeURIComponent(invite.id)}/revoke`, {});
            await loadInvites();
            toast('Invitation revoked. Its link and QR code no longer work.');
        }
        catch (error) {
            setInviteError(messageOf(error));
        }
        finally {
            setPendingInvite(null);
        }
    }
    function manage(contact: Contact) {
        open('Manage connection', <ConnectionActions contactId={contact.id}/>);
    }
    return <div className="connections-page">
    <PageHeading eyebrow="YOUR PEOPLE" title="Good company, close by." description="A private circle for every part of your life." action={<Button onClick={() => open('Invite your people', <InviteForm />)}><Icon name="plus"/>Invite someone</Button>}/>
    <div className="connections-layout">
      <section className="panel connections-main" aria-label="Your connections">
        <div className="section-heading"><div><h2>Your connections <span className="chip">{data.contacts.length}</span></h2><p className="muted">Circles help you choose who sees each moment. They are separate from chat groups.</p></div></div>
        <Field label="Find a connection"><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search name or circle"/></Field>
        <div className="segmented" role="group" aria-label="Filter connections">{[null, ...circles].map(circle => <button key={circle===null?'everyone':`circle:${circle}`} type="button" aria-pressed={filter === circle} className={filter === circle ? 'active' : ''} onClick={() => setFilter(circle)}>{circle === null ? 'Everyone' : circle}</button>)}</div>
        {error && <ErrorNotice message={error}/>}
        {contacts.length ? <div className="person-list">{contacts.map(contact => <article key={contact.id} className="person-row connection-person">
          <Link to={`/profile/${encodeURIComponent(contact.id)}`} className="person-identity"><Avatar person={contact} size="md"/><div><strong>{contact.name}</strong><p className="muted">{contact.bio || 'A familiar face in your world.'}</p></div></Link>
          <button className="chip circle-chip" type="button" onClick={() => open('Choose a circle', <CircleForm contact={contact} circles={circles}/>)} aria-label={`Change circle for ${contact.name}, currently ${contact.category}`}>{contact.category}</button>
          <div className="person-actions"><Button variant="secondary" onClick={() => void startChat(contact)} disabled={pendingChat !== null}><Icon name="chat"/>{pendingChat === contact.id ? 'Opening…' : 'Message'}</Button><button className="icon-button" aria-label={`Manage connection with ${contact.name}`} onClick={() => manage(contact)}><Icon name="more"/></button></div>
        </article>)}</div> : <EmptyState title={query ? 'No connections found' : filter === null ? 'Start with a hello.' : 'This circle is quiet.'} description={query ? 'Try another name or clear your search.' : 'Invite someone you trust, or move a connection into this circle.'}><Button onClick={() => open('Invite your people', <InviteForm />)}>Invite someone</Button></EmptyState>}
      </section>
      <aside className="connections-aside">
        <section className="panel invite-summary"><Icon name="qr" size={28}/><h2>A scan. A familiar face.</h2><p className="muted">Invite someone with a private link or QR code. They sign in and accept before you become connected.</p><Button variant="secondary" onClick={() => open('Invite your people', <InviteForm />)}>Create an invitation</Button><p className="notice">An invitation never opens your private posts or joins someone to a group chat.</p></section>
        <section className="panel settings-section" aria-label="Your invitations"><div className="section-heading"><h2>Invitations</h2></div>
          {inviteError && <><ErrorNotice message={inviteError}/><Button variant="secondary" onClick={() => void loadInvites()}>Try again</Button></>}
          {invitesLoading ? <p className="muted" role="status">Loading invitations…</p> : invites.length ? <div className="invitation-list">{invites.map(invite => {
                const expired = new Date(invite.expires).getTime() <= Date.now();
                const active = !invite.used && !invite.revoked && !expired;
                const status = invite.used ? 'Accepted' : invite.revoked ? 'Revoked' : expired ? 'Expired' : 'Waiting';
                return <div className="invitation-row" key={invite.id}><div><strong>{invite.category}</strong><span className="chip">{status}</span><p className="muted">{active ? 'Expires' : 'Expiry'} {inviteDate(invite.expires)}</p></div>{active && <Button variant="ghost" onClick={() => void revoke(invite)} disabled={pendingInvite !== null}>{pendingInvite === invite.id ? 'Revoking…' : 'Revoke'}</Button>}</div>;
            })}</div> : !inviteError && <p className="muted">Your invitations will appear here. Each link can be used once.</p>}
        </section>
      </aside>
    </div>
  </div>;
}
export default ConnectionsPage;
