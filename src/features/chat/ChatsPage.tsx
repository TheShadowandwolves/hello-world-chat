import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Avatar, Button, EmptyState, Field, Icon } from '../../components/ui';
import { MediaGallery } from '../../components/MediaGallery';
import { PollView } from '../../components/PollView';
import { api, ApiError, uploadMedia } from '../../lib/api';
import { clock, dateLabel, relative } from '../../lib/format';
import type { Bootstrap, Chat, ChatResponse, Message } from '../../lib/types';
import { useHwc } from '../../state/HwcContext';
import './chat.css';
type Draft = {
    text: string;
    file: File | null;
    reply: { id: string; authorId: string } | null;
};
type Group = Bootstrap['groups'][number];
const emptyDraft: Draft = { text: '', file: null, reply: null };
const reactions = [{ emoji: '❤️', label: 'Love' }, { emoji: '👍', label: 'Like' }, { emoji: '😂', label: 'Funny' }, { emoji: '🎉', label: 'Celebrate' }, { emoji: '😮', label: 'Surprised' }, { emoji: '🙏', label: 'Thanks' }];
const failure = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const denied = (error: unknown) => error instanceof ApiError && (error.status === 403 || error.status === 404);

function useChatAccess(chatId: string, authorId?: string) {
    const { data, close } = useHwc();
    const allowed = data.chats.some(chat => chat.id === chatId)
        && (!authorId || !data.blocked.some(person => person.id === authorId));
    useEffect(() => { if (!allowed) close(); }, [allowed, close]);
    return allowed;
}

function ChatAccessBoundary({ chatId, authorId, children }: { chatId: string; authorId?: string; children: ReactNode }) {
    const allowed = useChatAccess(chatId, authorId);
    return allowed ? children : null;
}

function MessageAccessBoundary({ message, children }: { message: Message; children: (current: Message) => ReactNode }) {
    const { revision, close, toast } = useHwc();
    const allowed = useChatAccess(message.chat_id, message.author.id);
    const [checked, setChecked] = useState<{ message: Message; revision: number } | null>(null);
    useEffect(() => {
        if (!allowed) return;
        let active = true;
        void api<{ message: Message }>(`/api/messages/${encodeURIComponent(message.id)}`).then(result => {
            if (!active) return;
            if (result.message.deleted) { close(); toast('This message was deleted.'); return; }
            setChecked({ message: result.message, revision });
        }).catch(error => {
            if (!active) return;
            close();
            toast(denied(error) ? 'This message is no longer available.' : `We could not check this message. ${failure(error)}`);
        });
        return () => { active = false; };
    }, [allowed, message.id, revision, close, toast]);
    if (!allowed) return null;
    const checking = checked?.revision !== revision;
    return <><div hidden={checking}>{checked && children(checked.message)}</div>{checking && <p className="chat-form-note" role="status">Checking this message…</p>}</>;
}
function ChatAvatar({ chat, userId }: {
    chat: Chat;
    userId: string;
}) {
    const other = chat.kind === 'private' ? chat.members.find(person => person.id !== userId) : null;
    if (other)
        return <Avatar person={other}/>;
    return <span className={`chat-avatar ${chat.kind === 'thread' ? 'thread' : ''}`} aria-hidden="true">{chat.photo ? <img src={chat.photo.url} alt=""/> : <Icon name={chat.kind === 'thread' ? 'thread' : 'people'} size={22}/>}</span>;
}
function NewChatForm({ onDone }: {
    onDone: (id: string) => Promise<void>;
}) {
    const { data, close } = useHwc();
    const [kind, setKind] = useState<'private' | 'group'>('private');
    const [name, setName] = useState('');
    const [search, setSearch] = useState('');
    const [members, setMembers] = useState<string[]>([]);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event: FormEvent) {
        event.preventDefault();
        if (!members.length) {
            setError('Choose at least one connection.');
            return;
        }
        if (kind === 'group' && !name.trim()) {
            setError('Give your group a name.');
            return;
        }
        setBusy(true);
        setError('');
        try {
            const result = await api<{
                id: string;
            }>('/api/chats', { kind, title: name.trim(), members });
            close();
            await onDone(result.id);
        }
        catch (error) {
            setError(failure(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <form className="chat-form" onSubmit={submit}>
    <p className="chat-form-note">A quiet hello or everyone together. Only your accepted connections can be added.</p>
    <div className="chat-kind-picker" aria-label="Chat type">{(['private', 'group'] as const).map(value => <button type="button" key={value} className={kind === value ? 'selected' : ''} aria-pressed={kind === value} onClick={() => { setKind(value); setMembers([]); }}><Icon name={value === 'private' ? 'chat' : 'people'} size={21}/><strong>{value === 'private' ? 'Private chat' : 'Group chat'}</strong><span>{value === 'private' ? 'Just the two of you' : 'Your people in one place'}</span></button>)}</div>
    {kind === 'group' && <Field label="Group name"><input value={name} onChange={event => setName(event.target.value)} maxLength={80} placeholder="Sunday lunch club" required autoComplete="off"/></Field>}
    <Field label={kind === 'private' ? 'Choose a person' : `Choose people · ${members.length} selected`}><input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search your connections"/></Field>
    <div className="chat-member-choices">{data.contacts.filter(person => person.name.toLowerCase().includes(search.toLowerCase())).map(person => <label key={person.id} className="chat-member-choice"><Avatar person={person} size="sm"/><span><strong>{person.name}</strong><small>{person.category}</small></span><input type={kind === 'private' ? 'radio' : 'checkbox'} name="members" checked={members.includes(person.id)} onChange={event => setMembers(current => kind === 'private' ? [person.id] : event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))}/></label>)}{!data.contacts.length && <p className="chat-form-note">Connect with someone from the Connections screen first.</p>}</div>
    <p className="chat-form-note">{kind === 'group' ? 'Every member can start a focused conversation from a group message. New members can view the group’s message history.' : 'Private messages stay between the two of you.'}</p>
    {error && <p role="alert" className="chat-form-error">{error}</p>}
    <Button disabled={busy || !data.contacts.length} type="submit">{busy ? 'Starting…' : kind === 'group' ? 'Create group' : 'Start chatting'}<Icon name="arrow" size={17}/></Button>
  </form>;
}
function StartConversationForm({ message, onDone }: {
    message: Message;
    onDone: (id: string) => Promise<void>;
}) {
    const { close } = useHwc();
    const [title, setTitle] = useState(message.body.slice(0, 70));
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function submit(event: FormEvent) {
        event.preventDefault();
        setError('');
        setBusy(true);
        try {
            const result = await api<{
                id: string;
            }>('/api/threads', { sourceType: 'message', sourceId: message.id, title: title.trim() });
            close();
            await onDone(result.id);
        }
        catch (error) {
            setError(failure(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <form className="chat-form" onSubmit={submit}><p className="chat-form-note">Give this thought a little more room. Everyone in the original group can discover and join this conversation.</p><blockquote className="chat-context-quote"><strong>{message.author.name}</strong><p>{message.body || (message.poll ? message.poll.question : 'Shared media')}</p></blockquote><Field label="Conversation name"><input value={title} onChange={event => setTitle(event.target.value)} maxLength={100} required autoFocus placeholder="What shall we call it?"/></Field>{error && <p className="chat-form-error" role="alert">{error}</p>}<Button disabled={busy}>{busy ? 'Creating…' : 'Start conversation'}<Icon name="thread" size={18}/></Button></form>;
}
function PollComposer({ chatId, onDone }: {
    chatId: string;
    onDone: () => Promise<void>;
}) {
    const { close } = useHwc();
    const [question, setQuestion] = useState('');
    const [options, setOptions] = useState(['', '']);
    const [deadline, setDeadline] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event: FormEvent) {
        event.preventDefault();
        setError('');
        const answers = options.map(option => option.trim()).filter(Boolean);
        if (answers.length < 2 || new Set(answers.map(answer => answer.toLowerCase())).size !== answers.length) {
            setError('Add at least two different options.');
            return;
        }
        if (deadline && new Date(deadline).getTime() <= Date.now()) {
            setError('Choose a closing time in the future.');
            return;
        }
        setBusy(true);
        try {
            await api(`/api/chats/${encodeURIComponent(chatId)}/messages`, { body: '', poll: { question: question.trim(), options: answers, ...(deadline ? { closesAt: new Date(deadline).toISOString() } : {}) } });
            close();
            await onDone();
        }
        catch (error) {
            setError(failure(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <form onSubmit={submit} className="chat-form"><p className="chat-form-note">One question. A little easier to decide together. Each person gets one changeable vote until the poll closes.</p><Field label="Your question"><input value={question} onChange={event => setQuestion(event.target.value)} required maxLength={160} autoFocus placeholder="Where shall we meet?"/></Field>{options.map((option, index) => <div key={index} className="chat-poll-option"><Field label={`Option ${index + 1}`}><input value={option} onChange={event => setOptions(current => current.map((value, position) => position === index ? event.target.value : value))} required maxLength={80}/></Field>{options.length > 2 && <button className="chat-icon-button" type="button" onClick={() => setOptions(current => current.filter((_, position) => position !== index))} aria-label={`Remove option ${index + 1}`}><Icon name="close" size={18}/></button>}</div>)}{options.length < 6 && <Button type="button" variant="ghost" onClick={() => setOptions(current => [...current, ''])}><Icon name="plus" size={16}/>Add an option</Button>}<Field label="Closes at (optional)"><input type="datetime-local" value={deadline} onChange={event => setDeadline(event.target.value)}/></Field>{error && <p role="alert" className="chat-form-error">{error}</p>}<Button disabled={busy}>{busy ? 'Sharing…' : 'Share poll'}<Icon name="poll" size={18}/></Button></form>;
}
function EditMessageForm({ message, onDone }: {
    message: Message;
    onDone: () => Promise<void>;
}) {
    const { close } = useHwc();
    const [body, setBody] = useState(message.body);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    async function submit(event: FormEvent) {
        event.preventDefault();
        setBusy(true);
        setError('');
        try {
            await api(`/api/messages/${encodeURIComponent(message.id)}/edit`, { body });
            close();
            await onDone();
        }
        catch (error) {
            setError(failure(error));
        }
        finally {
            setBusy(false);
        }
    }
    return <form className="chat-form" onSubmit={submit}><p className="chat-form-note">You can edit your message for 24 hours after sending. An edited label stays visible.</p><Field label="Message"><textarea value={body} onChange={event => setBody(event.target.value)} maxLength={4000} rows={5} autoFocus required={!message.media && !message.poll}/></Field>{error && <p className="chat-form-error" role="alert">{error}</p>}<Button disabled={busy}>{busy ? 'Saving…' : 'Save changes'}</Button></form>;
}
function DeleteMessageForm({ message, onDone }: {
    message: Message;
    onDone: () => Promise<void>;
}) {
    const { close } = useHwc();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    return <div className="chat-form"><p>This removes the message and its attachment from the chat. A “Message deleted” notice keeps the conversation in order.</p><p className="chat-form-note">Any existing focused conversation keeps its link to the original message.</p>{error && <p role="alert" className="chat-form-error">{error}</p>}<Button variant="danger" disabled={busy} onClick={async () => { setBusy(true); try {
        await api(`/api/messages/${encodeURIComponent(message.id)}/delete`, {});
        close();
        await onDone();
    }
    catch (error) {
        setError(failure(error));
        setBusy(false);
    } }}> {busy ? 'Deleting…' : 'Delete message'}</Button></div>;
}
function ReportMessageForm({ messageId }: {
    messageId: string;
}) {
    const [reason, setReason] = useState('Bullying or harassment');
    const [detail, setDetail] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { toast, close } = useHwc();
    return <form className="chat-form" onSubmit={async (event) => { event.preventDefault(); setBusy(true); try {
        const result = await api<{
            notice: string;
        }>('/api/reports', { targetType: 'message', targetId: messageId, reason: `${reason}${detail.trim() ? `: ${detail.trim()}` : ''}` });
        close();
        toast(result.notice);
    }
    catch (error) {
        setError(failure(error));
        setBusy(false);
    } }}><p className="chat-form-note">Reports are stored locally in this development app. There is no staffed moderation or emergency response service.</p><Field label="What’s wrong?"><select value={reason} onChange={event => setReason(event.target.value)}><option>Bullying or harassment</option><option>Content should be marked 18+</option><option>Unwanted or unsafe contact</option><option>Spam or misleading content</option><option>Other concern</option></select></Field><Field label="More detail (optional)"><textarea value={detail} onChange={event => setDetail(event.target.value)} maxLength={600} rows={3}/></Field>{error && <p role="alert" className="chat-form-error">{error}</p>}<Button disabled={busy}>{busy ? 'Saving…' : 'Save report'}<Icon name="flag" size={17}/></Button></form>;
}
function ReactionPicker({ message, onDone }: {
    message: Message;
    onDone: () => Promise<void>;
}) {
    const { close } = useHwc();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    return <div className="chat-form"><p className="chat-form-note">A little response goes a long way. Choose a reaction again to remove it.</p><div className="chat-reaction-picker">{reactions.map(reaction => <button type="button" key={reaction.emoji} disabled={busy} aria-pressed={message.reactions.some(item => item.emoji === reaction.emoji && item.mine)} onClick={async () => { setBusy(true); try {
        await api(`/api/messages/${encodeURIComponent(message.id)}/reaction`, { emoji: reaction.emoji });
        close();
        await onDone();
    }
    catch (error) {
        setError(failure(error));
        setBusy(false);
    } }}><span aria-hidden="true">{reaction.emoji}</span>{reaction.label}</button>)}</div>{error && <p role="alert" className="chat-form-error">{error}</p>}</div>;
}
function GroupInfo({ chat, onLeft }: {
    chat: Chat;
    onLeft: () => void;
}) {
    const { data, revision, refresh, toast, close } = useHwc();
    const allowed = useChatAccess(chat.id);
    const group = data.groups.find(item => item.id === chat.group_id) ?? null;
    const formDirty = useRef(false);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [name, setName] = useState(chat.title);
    const [description, setDescription] = useState(chat.description);
    const [photo, setPhoto] = useState<File | null>(null);
    const [members, setMembers] = useState<string[]>([]);
    const [memberRole, setMemberRole] = useState<'member' | 'admin'>('member');
    const [transferTo, setTransferTo] = useState('');
    const [confirmLeave, setConfirmLeave] = useState(false);
    const [removeTarget, setRemoveTarget] = useState<string | null>(null);
    const groupId = chat.group_id;
    const load = useCallback(async () => {
        if (!groupId)
            return;
        const result = await api<{
            group: Group;
        }>(`/api/groups/${encodeURIComponent(groupId)}`);
        if (!formDirty.current) {
            setName(result.group.name);
            setDescription(result.group.description);
        }
    }, [groupId]);
    useEffect(() => { let active = true; if (groupId && allowed)
        api<{
            group: Group;
        }>(`/api/groups/${encodeURIComponent(groupId)}`).then(result => { if (active) {
            if (!formDirty.current) {
                setName(result.group.name);
                setDescription(result.group.description);
            }
        } }).catch(error => { if (active) {
            if (denied(error)) close();
            else setError(failure(error));
        } }); return () => { active = false; }; }, [groupId, allowed, revision, close]);
    const manager = group?.role === 'owner' || group?.role === 'admin';
    const people = group?.members ?? data.chats.find(item => item.id === chat.id)?.members ?? [];
    const available = data.contacts.filter(person => !people.some(member => member.id === person.id));
    async function change(path: string, body: unknown, message: string) {
        setBusy(true);
        setError('');
        try {
            await api(path, body);
            try { await load(); await refresh(); toast(message); }
            catch (error) {
                if (denied(error)) close();
                toast(`${message} Updates are delayed. ${failure(error)}`);
            }
        }
        catch (error) {
            if (denied(error)) close();
            setError(failure(error));
        }
        finally {
            setBusy(false);
        }
    }
    if (!allowed) return null;
    return <div className="chat-form chat-group-info">
    {!groupId && <><h3>{chat.title}</h3><p className="chat-form-note">{chat.source_type === 'post' ? 'This conversation follows the original post’s current audience. Changing the post’s sharing relationships can change who can participate.' : 'Messages and attachments are shared only with the people in this chat.'}</p></>}
    {groupId && !group && !error && <p role="status">Loading group details…</p>}
    {group && (manager ? <form className="chat-form" onChange={() => { formDirty.current = true; }} onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(''); try {
        const media = photo ? await uploadMedia(photo, Boolean(chat.adult)) : null;
        await api(`/api/groups/${encodeURIComponent(groupId!)}`, { name, description, ...(media ? { avatarMediaId: media.id } : {}) });
        setPhoto(null);
        formDirty.current = false;
        try { await load(); await refresh(); toast('Group details saved.'); }
        catch (error) { if (denied(error)) close(); toast(`Group details saved. Updates are delayed. ${failure(error)}`); }
    }
    catch (error) {
        if (denied(error)) close();
        setError(failure(error));
    }
    finally {
        setBusy(false);
    } }}><Field label="Group name"><input required maxLength={80} value={name} onChange={event => setName(event.target.value)}/></Field><Field label="About this group"><textarea maxLength={500} rows={3} value={description} onChange={event => setDescription(event.target.value)}/></Field><Field label="Group photo (optional)"><input type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setPhoto(event.target.files?.[0] ?? null)}/></Field><Button disabled={busy}>{busy ? 'Saving…' : 'Save group details'}</Button></form> : <><h3>{group.name}</h3><p className="chat-form-note">{group.description || 'A shared space for your people.'}</p></>)}
    {groupId && <p className="chat-form-note"><Icon name="thread" size={16}/>Group conversations follow this membership. Removing a person also removes their access to those conversations.</p>}
    <h3 className="chat-section-title">{chat.source_type === 'post' && !groupId ? 'Current participants' : `People · ${people.length}`}</h3>
    <div className="chat-group-members">{people.map(person => {
            const role = group?.memberRoles.find(item => item.userId === person.id)?.role;
            const canRemove = manager && person.id !== data.user.id && role !== 'owner' && (group?.role === 'owner' || role !== 'admin');
            return <div className="chat-group-member" key={person.id}>
        <Avatar person={person} size="sm"/>
        <span><strong>{person.name}{person.id === data.user.id ? ' (you)' : ''}</strong>{role && <small>{role}</small>}</span>
        {group?.role === 'owner' && role !== 'owner' && <select aria-label={`Permissions for ${person.name}`} value={role ?? 'member'} disabled={busy} onChange={event => void change(`/api/groups/${encodeURIComponent(groupId!)}/members`, { members: [person.id], role: event.target.value }, 'Member permissions updated.')}><option value="member">Member</option><option value="admin">Admin</option></select>}
        {canRemove && (removeTarget === person.id ? <div className="chat-remove-confirm"><span>Remove access?</span><Button type="button" variant="danger" disabled={busy} onClick={async () => { await change(`/api/groups/${encodeURIComponent(groupId!)}/members/${encodeURIComponent(person.id)}/remove`, {}, 'Member removed.'); setRemoveTarget(null); }}>Remove</Button><Button type="button" variant="ghost" disabled={busy} onClick={() => setRemoveTarget(null)}>Cancel</Button></div> : <Button type="button" variant="ghost" disabled={busy} onClick={() => setRemoveTarget(person.id)}>Remove</Button>)}
      </div>;
        })}</div>
    {group && <label className="chat-group-mute"><span><strong>Mute this group</strong><small>Pause new notifications from this group and its focused conversations. Messages still arrive.</small></span><input type="checkbox" checked={group.notificationMuted} disabled={busy} onChange={event => void change(`/api/groups/${encodeURIComponent(groupId!)}/notifications`, { muted: event.target.checked }, event.target.checked ? 'Group notifications muted.' : 'Group notifications restored.')}/></label>}
    {manager && available.length > 0 && <form className="chat-form chat-group-add" onSubmit={async (event) => { event.preventDefault(); await change(`/api/groups/${encodeURIComponent(groupId!)}/members`, { members, role: memberRole }, 'People added to the group.'); setMembers([]); }}><h3 className="chat-section-title">Add your connections</h3><p className="chat-form-note">New members can read existing group messages and its focused conversations.</p><div className="chat-member-choices">{available.map(person => <label key={person.id} className="chat-member-choice"><Avatar person={person} size="sm"/><span>{person.name}</span><input type="checkbox" checked={members.includes(person.id)} onChange={event => setMembers(current => event.target.checked ? [...current, person.id] : current.filter(id => id !== person.id))}/></label>)}</div>{group?.role === 'owner' && <Field label="Member permissions"><select value={memberRole} onChange={event => setMemberRole(event.target.value as 'member' | 'admin')}><option value="member">Member · chat and join conversations</option><option value="admin">Admin · also manage group details and members</option></select></Field>}<Button variant="secondary" disabled={busy || !members.length}>Add {members.length || ''} {members.length === 1 ? 'person' : 'people'}</Button></form>}
    {group && <div className="chat-group-leave">{!confirmLeave ? <Button type="button" variant="ghost" onClick={() => setConfirmLeave(true)}>Leave group</Button> : <><p>Leave this group and its conversations?</p>{group.role === 'owner' && <Field label="Transfer ownership first"><select value={transferTo} onChange={event => setTransferTo(event.target.value)} required><option value="">Choose a new owner</option>{people.filter(person => person.id !== data.user.id).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}</select></Field>}<div className="chat-form-actions"><Button variant="secondary" onClick={() => setConfirmLeave(false)} disabled={busy}>Stay</Button><Button variant="danger" disabled={busy || (group.role === 'owner' && !transferTo)} onClick={async () => { setBusy(true); try {
        await api(`/api/groups/${encodeURIComponent(groupId!)}/leave`, group.role === 'owner' ? { transferTo } : {});
        close();
        onLeft();
        await refresh();
        toast('You left the group.');
    }
    catch (error) {
        setError(failure(error));
        setBusy(false);
    } }}>Leave group</Button></div></>}</div>}
    {error && <p className="chat-form-error" role="alert">{error}</p>}
    <Link to="/profile" className="text-link" onClick={close}><Icon name="bell" size={17}/>Notification preferences<Icon name="arrow" size={16}/></Link>
  </div>;
}
export default function ChatsPage() {
    const { data, revision, refresh, toast, open, close, online } = useHwc();
    const { chatId } = useParams<{
        chatId: string;
    }>();
    const navigate = useNavigate();
    const [response, setResponse] = useState<ChatResponse | null>(null);
    const [responseRevision, setResponseRevision] = useState(-1);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [listSearch, setListSearch] = useState('');
    const [filter, setFilter] = useState<'all' | 'private' | 'group'>('all');
    const [searchOpen, setSearchOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [appliedQuery, setAppliedQuery] = useState('');
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [sending, setSending] = useState(false);
    const [olderLoading, setOlderLoading] = useState(false);
    const [reload, setReload] = useState(0);
    const [preview, setPreview] = useState<{ file: File; url: string } | null>(null);
    const sendLock = useRef(false);
    const latestData = useRef(data);
    const requestVersion = useRef(0);
    const activeChat = useRef(chatId);
    const activeQuery = useRef(appliedQuery);
    const readMarkers = useRef(new Map<string, string>());
    const typingSent = useRef(new Map<string, number>());
    const scroller = useRef<HTMLDivElement>(null);
    const composer = useRef<HTMLTextAreaElement>(null);
    const fileInput = useRef<HTMLInputElement>(null);
    const stickToBottom = useRef(true);
    const olderScroll = useRef<{
        height: number;
        top: number;
    } | null>(null);
    const allowedChat = data.chats.find(chat => chat.id === chatId);
    const blockedIds = new Set(data.blocked.map(person => person.id));
    const current: ChatResponse | null = response && response.chat.id === chatId && allowedChat ? {
        ...response,
        chat: allowedChat,
        source: responseRevision === revision && response.source && !blockedIds.has(response.source.author.id) ? response.source : null,
        messages: response.messages.filter(message => !blockedIds.has(message.author.id)).map(message => ({
            ...message,
            replyTo: message.replyTo && !blockedIds.has(message.replyTo.author.id) ? message.replyTo : null,
            threadId: message.threadId && data.chats.some(chat => chat.id === message.threadId) ? message.threadId : null,
        })),
        typing: response.typing.filter(person => !blockedIds.has(person.id)),
    } : null;
    const storedDraft = chatId ? drafts[chatId] ?? emptyDraft : emptyDraft;
    const draft: Draft = { ...storedDraft, reply: allowedChat && storedDraft.reply && !blockedIds.has(storedDraft.reply.authorId) ? storedDraft.reply : null };
    const replyMessage = responseRevision === revision ? current?.messages.find(message => message.id === draft.reply?.id && !message.deleted) ?? null : null;
    const previewUrl = preview?.file === draft.file ? preview.url : '';
    latestData.current = data;
    activeChat.current = chatId;
    activeQuery.current = appliedQuery;
    useEffect(() => {
        const allowedIds = new Set(data.chats.map(chat => chat.id));
        const blocked = new Set(data.blocked.map(person => person.id));
        setDrafts(previous => {
            let changed = false;
            const next = { ...previous };
            for (const [id, saved] of Object.entries(previous)) {
                if (saved.reply && (!allowedIds.has(id) || blocked.has(saved.reply.authorId))) {
                    next[id] = { ...saved, reply: null }; changed = true;
                }
            }
            return changed ? next : previous;
        });
        if (response && !allowedIds.has(response.chat.id)) setResponse(null);
    }, [data, response]);
    useEffect(() => { setQuery(''); setAppliedQuery(''); setSearchOpen(false); stickToBottom.current = true; setError(''); }, [chatId]);
    useEffect(() => { const timer = window.setTimeout(() => setAppliedQuery(query.trim()), 250); return () => window.clearTimeout(timer); }, [query]);
    useEffect(() => {
        if (!chatId) {
            setResponse(null);
            return;
        }
        const version = ++requestVersion.current;
        let active = true;
        setLoading(true);
        setError('');
        const search = new URLSearchParams({ limit: '50', ...(appliedQuery ? { q: appliedQuery } : {}) });
        api<ChatResponse>(`/api/chats/${encodeURIComponent(chatId)}?${search}`).then(result => {
            if (!active || version !== requestVersion.current)
                return;
            setResponse(result);
            setResponseRevision(revision);
            setDrafts(previous => {
                const saved = previous[chatId];
                if (appliedQuery || !saved?.reply || result.messages.some(message => message.id === saved.reply?.id && !message.deleted)) return previous;
                return { ...previous, [chatId]: { ...saved, reply: null } };
            });
            if (!appliedQuery && result.chat.unreadCount > 0 && document.visibilityState === 'visible') {
                const marker = result.messages.at(-1)?.id ?? '';
                if (readMarkers.current.get(chatId) !== marker) {
                    readMarkers.current.set(chatId, marker);
                    void api(`/api/chats/${encodeURIComponent(chatId)}/read`, {}).then(() => refresh()).catch(() => { readMarkers.current.delete(chatId); });
                }
            }
        }).catch(error => { if (active && version === requestVersion.current) {
            setResponse(null);
            setError(failure(error));
        } }).finally(() => { if (active && version === requestVersion.current)
            setLoading(false); });
        return () => { active = false; };
    }, [chatId, appliedQuery, revision, reload, refresh]);
    useEffect(() => {
        if (!draft.file) {
            setPreview(null);
            return;
        }
        const url = URL.createObjectURL(draft.file);
        setPreview({ file: draft.file, url });
        return () => URL.revokeObjectURL(url);
    }, [draft.file]);
    useEffect(() => () => { if (chatId)
        void api(`/api/chats/${encodeURIComponent(chatId)}/typing`, { typing: false }).catch(() => undefined); }, [chatId]);
    useLayoutEffect(() => {
        const area = scroller.current;
        if (!area)
            return;
        if (olderScroll.current) {
            area.scrollTop = area.scrollHeight - olderScroll.current.height + olderScroll.current.top;
            olderScroll.current = null;
        }
        else if (appliedQuery)
            area.scrollTop = 0;
        else if (stickToBottom.current)
            area.scrollTop = area.scrollHeight;
    }, [response, appliedQuery]);
    function updateDraft(changes: Partial<Draft>, targetId = chatId) {
        if (!targetId)
            return;
        setDrafts(currentDrafts => ({ ...currentDrafts, [targetId]: { ...emptyDraft, ...currentDrafts[targetId], ...changes } }));
    }
    async function refreshAfterAction() {
        try {
            await refresh();
        }
        catch (error) {
            toast(`Saved, but updates are delayed. ${failure(error)}`);
        }
    }
    async function onCreated(id: string) { navigate(`/chats/${encodeURIComponent(id)}`); await refreshAfterAction(); }
    async function onChanged() { setReload(value => value + 1); await refreshAfterAction(); }
    function newChat() { open('Start a little hello', <NewChatForm onDone={onCreated}/>); }
    function openMessageDialog(title: string, message: Message, content: (source: Message) => ReactNode) {
        open(title, <MessageAccessBoundary message={message}>{content}</MessageAccessBoundary>);
    }
    function reactionDialog(message: Message) {
        openMessageDialog('Send a little reaction', message, source => <ReactionPicker message={source} onDone={onChanged}/>);
    }
    function reply(message: Message) { updateDraft({ reply: { id: message.id, authorId: message.author.id } }); close(); composer.current?.focus(); }
    function thread(message: Message) { if (message.threadId)
        navigate(`/chats/${encodeURIComponent(message.threadId)}`);
    else
        openMessageDialog('Follow that thought', message, source => <StartConversationForm message={source} onDone={onCreated}/>); }
    function options(message: Message) {
        openMessageDialog('Message options', message, source => <div className="chat-message-menu">
            <Button variant="ghost" onClick={() => reply(source)}><Icon name="reply" size={18}/>Reply to message</Button>
            <Button variant="ghost" onClick={() => reactionDialog(source)}><Icon name="heart" size={18}/>React</Button>
            {current?.chat.kind === 'group' && <Button variant="ghost" onClick={() => { close(); thread(source); }}><Icon name="thread" size={18}/>{source.threadId ? 'Open conversation' : 'Start a conversation'}</Button>}
            {source.canEdit && <Button variant="ghost" onClick={() => openMessageDialog('Edit message', source, fresh => <EditMessageForm message={fresh} onDone={onChanged}/>)}><Icon name="edit" size={18}/>Edit message</Button>}
            {source.canDelete && <Button variant="danger" onClick={() => openMessageDialog('Delete this message?', source, fresh => <DeleteMessageForm message={fresh} onDone={onChanged}/>)}><Icon name="trash" size={18}/>Delete message</Button>}
            {source.author.id !== data.user.id && <Button variant="ghost" onClick={() => openMessageDialog('Report this message', source, fresh => <ReportMessageForm messageId={fresh.id}/>)}><Icon name="flag" size={18}/>Report message</Button>}
        </div>);
    }
    async function react(message: Message, emoji: string) {
        try {
            await api(`/api/messages/${encodeURIComponent(message.id)}/reaction`, { emoji });
            setReload(value => value + 1);
            await refresh();
        }
        catch (error) {
            toast(failure(error));
        }
    }
    async function send(event?: FormEvent) {
        event?.preventDefault();
        if (!chatId || !current || !online || sendLock.current || (!draft.text.trim() && !draft.file))
            return;
        if (draft.reply && !replyMessage) { toast('Your reply is being checked. Please try again in a moment.'); return; }
        const targetId = chatId, submitted = draft;
        sendLock.current = true;
        setSending(true);
        try {
            const media = submitted.file ? await uploadMedia(submitted.file, Boolean(current.chat.adult)) : null;
            if (!latestData.current.chats.some(chat => chat.id === targetId)) {
                updateDraft({ reply: null }, targetId);
                throw new Error('This chat is no longer available. Your unsent message is kept locally.');
            }
            if (submitted.reply && latestData.current.blocked.some(person => person.id === submitted.reply?.authorId)) {
                updateDraft({ reply: null }, targetId);
                throw new Error('The original message is no longer available. Your unsent message is kept locally.');
            }
            await api(`/api/chats/${encodeURIComponent(targetId)}/messages`, { body: submitted.text.trim(), ...(media ? { mediaId: media.id } : {}), ...(submitted.reply ? { replyTo: submitted.reply.id } : {}) });
            setDrafts(value => { const latest = value[targetId] ?? emptyDraft; return { ...value, [targetId]: { text: latest.text === submitted.text ? '' : latest.text, file: latest.file === submitted.file ? null : latest.file, reply: latest.reply?.id === submitted.reply?.id ? null : latest.reply } }; });
            if (activeChat.current === targetId) stickToBottom.current = true;
            void api(`/api/chats/${encodeURIComponent(targetId)}/typing`, { typing: false }).catch(() => undefined);
            await refreshAfterAction();
            if (activeChat.current === targetId) {
                setReload(value => value + 1);
                composer.current?.focus();
            }
        }
        catch (error) {
            if (denied(error)) {
                updateDraft({ reply: null }, targetId);
                if (activeChat.current === targetId) setResponse(null);
                void refresh().catch(() => undefined);
            }
            toast(failure(error));
        }
        finally {
            sendLock.current = false;
            setSending(false);
        }
    }
    async function loadOlder() {
        if (!chatId || !current?.nextCursor || olderLoading)
            return;
        const targetId = chatId, targetQuery = appliedQuery, version = requestVersion.current;
        setOlderLoading(true);
        try {
            const params = new URLSearchParams({ before: current.nextCursor, limit: '50', ...(appliedQuery ? { q: appliedQuery } : {}) });
            const result = await api<ChatResponse>(`/api/chats/${encodeURIComponent(chatId)}?${params}`);
            if (activeChat.current !== targetId || activeQuery.current !== targetQuery || requestVersion.current !== version)
                return;
            if (scroller.current)
                olderScroll.current = { height: scroller.current.scrollHeight, top: scroller.current.scrollTop };
            setResponse(previous => previous?.chat.id === targetId ? { ...previous, nextCursor: result.nextCursor, messages: [...result.messages, ...previous.messages.filter(message => !result.messages.some(item => item.id === message.id))] } : previous);
        }
        catch (error) {
            toast(failure(error));
        }
        finally {
            setOlderLoading(false);
        }
    }
    function textChanged(text: string) {
        updateDraft({ text });
        if (!chatId || !online)
            return;
        const now = Date.now();
        if (!text.trim() || now - (typingSent.current.get(chatId) ?? 0) > 2000) {
            typingSent.current.set(chatId, now);
            void api(`/api/chats/${encodeURIComponent(chatId)}/typing`, { typing: Boolean(text.trim()) }).catch(() => undefined);
        }
    }
    const chats = data.chats.filter(chat => chat.kind !== 'thread' && (filter === 'all' || chat.kind === filter)
        && `${chat.title} ${chat.latest?.body ?? ''}`.toLowerCase().includes(listSearch.toLowerCase()));
    const groupThreads = current?.chat.kind === 'group' ? data.chats.filter(chat => chat.kind === 'thread' && chat.group_id === current.chat.group_id) : [];
    const sourceGroup = current?.chat.group_id ? data.chats.find(chat => chat.kind === 'group' && chat.group_id === current.chat.group_id) : null;
    let lastDay = '';
    return <div className={`chats-page ${chatId ? 'has-selection' : ''}`}>
    <header className="chat-page-heading"><div><p className="page-eyebrow">Your everyday hellos</p><h1>Chats</h1><p>Close to your people, wherever you are.</p></div><Button onClick={newChat}><Icon name="plus" size={19}/>New chat</Button></header>
    <div className="chat-workspace">
      <aside className="chat-index" aria-label="Your chats"><div className="chat-index-tools"><label className="chat-search"><Icon name="search" size={18}/><span className="sr-only">Search your chats</span><input type="search" value={listSearch} onChange={event => setListSearch(event.target.value)} placeholder="Find a person or group"/></label><div className="chat-filter-tabs" aria-label="Chat filter">{(['all', 'private', 'group'] as const).map(value => <button key={value} className={filter === value ? 'active' : ''} aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : value === 'private' ? 'People' : 'Groups'}</button>)}</div></div><div className="chat-index-list">{chats.map(chat => <Link key={chat.id} to={`/chats/${encodeURIComponent(chat.id)}`} aria-current={chatId === chat.id ? 'page' : undefined} className={`chat-index-row ${chatId === chat.id ? 'selected' : ''}`}><ChatAvatar chat={chat} userId={data.user.id}/><div className="chat-index-copy"><div><h2>{chat.title}</h2>{chat.latest && <time dateTime={chat.latest.created}>{relative(chat.latest.created)}</time>}</div><p className={chat.unreadCount ? 'unread' : ''}>{chat.latest?.own ? 'You: ' : ''}{chat.latest?.body || 'Say the first hello'}</p></div>{chat.unreadCount > 0 && <span className="unread-count" aria-label={`${chat.unreadCount} unread messages`}>{chat.unreadCount > 99 ? '99+' : chat.unreadCount}</span>}</Link>)}{!chats.length && <div className="chat-index-empty"><Icon name="chat" size={26}/><h3>{listSearch ? 'No matching chats' : 'Your next hello starts here'}</h3><p>{listSearch ? 'Try another name or word.' : 'Start a private chat or bring a group together.'}</p>{!listSearch && <Button variant="secondary" onClick={newChat}>Start a chat</Button>}</div>}</div><Link className="chat-conversations-link" to="/conversations"><Icon name="thread" size={20}/><span>Focused conversations</span><Icon name="arrow" size={18}/></Link></aside>
      <section className="chat-room" aria-label={current ? `Chat with ${current.chat.title}` : 'Selected chat'}>
        {!chatId && <div className="chat-room-welcome"><span className="chat-welcome-mark"><Icon name="chat" size={38}/></span><p className="page-eyebrow">A small hello goes a long way</p><h2>Good conversations.<br />Your favourite people.</h2><p>Pick a chat, or make a little space for someone.</p><Button onClick={newChat}><Icon name="plus" size={18}/>Start a chat</Button><Link to="/conversations" className="text-link">Follow a focused conversation<Icon name="arrow" size={16}/></Link></div>}
        {chatId && !current && loading && <div className="chat-room-status" role="status"><span className="chat-loading-line"/><p>Opening your conversation…</p></div>}
        {chatId && !current && !loading && !error && <div className="chat-room-status"><Icon name="lock" size={30}/><h2>Check this conversation</h2><p>Refresh your chat list to confirm current access. Your unsent text stays here.</p><div className="chat-form-actions"><Button variant="secondary" onClick={() => navigate('/chats')}>Back to chats</Button><Button onClick={() => void refresh().then(() => setReload(value => value + 1)).catch(error => toast(failure(error)))}>Refresh chat list</Button></div></div>}
        {chatId && error && <div className="chat-room-status"><Icon name="chat" size={30}/><h2>We couldn’t open this chat</h2><p role="alert">{error}</p><div className="chat-form-actions"><Button variant="secondary" onClick={() => navigate('/chats')}>Back to chats</Button><Button onClick={() => setReload(value => value + 1)}>Try again</Button></div></div>}
        {current && <>
          <header className="chat-room-header">
            <button className="chat-icon-button chat-mobile-back" aria-label="Back to chats" onClick={() => navigate('/chats')}><Icon name="back" size={22}/></button>
            <ChatAvatar chat={current.chat} userId={data.user.id}/>
            <div className="chat-header-title"><h2><button onClick={() => open(current.chat.group_id ? 'About this group' : 'About this chat', <GroupInfo chat={current.chat} onLeft={() => navigate('/chats')}/>)}>{current.chat.title}</button></h2><span>{current.chat.kind === 'private' ? 'Private chat' : current.chat.kind === 'group' ? `${current.chat.memberCount} people · Group chat` : current.chat.source_type === 'message' ? 'Conversation from a group message' : 'Conversation from a post'}{current.chat.adult ? ' · 18+' : ''}</span></div>
            <button className={`chat-icon-button ${searchOpen ? 'active' : ''}`} onClick={() => { setSearchOpen(value => !value); if (searchOpen) {
            setQuery('');
            setAppliedQuery('');
        } }} aria-label="Search this chat" aria-expanded={searchOpen}><Icon name="search" size={20}/></button>
            <button className="chat-icon-button" aria-label="Chat details and members" onClick={() => open(current.chat.group_id ? 'About this group' : 'About this chat', <GroupInfo chat={current.chat} onLeft={() => navigate('/chats')}/>)}><Icon name="more" size={22}/></button>
          </header>
          {searchOpen && <div className="chat-in-search"><label className="chat-search"><Icon name="search" size={18}/><span className="sr-only">Search messages in this chat</span><input type="search" autoFocus placeholder="Search messages in this chat" value={query} onChange={event => setQuery(event.target.value)}/></label><span role="status">{appliedQuery ? `${current.messages.length}${current.nextCursor ? '+' : ''} ${current.messages.length === 1 ? 'result' : 'results'}` : 'Search message text'}</span></div>}
          {current.source && <div className="chat-source-context"><span><Icon name="thread" size={19}/></span><div><p>{current.source.kind === 'message' ? 'Started with a message from' : 'Started with a post by'} <strong>{current.source.author.name}</strong></p><blockquote>{current.source.deleted ? 'Original message deleted' : current.source.body || 'Shared media or a poll'}</blockquote></div>{sourceGroup && <Link to={`/chats/${encodeURIComponent(sourceGroup.id)}`} className="text-link">{sourceGroup.title}<Icon name="arrow" size={16}/></Link>}</div>}
          {groupThreads.length > 0 && <details className="chat-group-conversations"><summary><Icon name="thread" size={16}/><span>{groupThreads.length} focused {groupThreads.length === 1 ? 'conversation' : 'conversations'} in this group</span>{groupThreads.some(chat => chat.unreadCount > 0) && <span className="chat-unread-dot" aria-label="Unread conversations"/>}</summary><div>{groupThreads.slice(0, 6).map(chat => <Link to={`/chats/${encodeURIComponent(chat.id)}`} key={chat.id}><span>{chat.title}</span>{chat.unreadCount > 0 && <span className="unread-count">{chat.unreadCount}</span>}<Icon name="arrow" size={15}/></Link>)}{groupThreads.length > 6 && <Link to="/conversations">View all conversations<Icon name="arrow" size={15}/></Link>}</div></details>}
          {!online && <p className="chat-offline" role="status"><Icon name="link" size={16}/>Connection paused. Your draft is kept here; sending needs a connection.</p>}
          <div className="chat-message-scroll" ref={scroller} onScroll={() => { const area = scroller.current; if (area)
            stickToBottom.current = area.scrollHeight - area.scrollTop - area.clientHeight < 90; }}>
            {current.nextCursor && <div className="chat-load-older"><Button variant="ghost" disabled={olderLoading} onClick={() => void loadOlder()}>{olderLoading ? 'Loading…' : appliedQuery ? 'Load earlier results' : 'Load earlier messages'}</Button></div>}
            {!current.messages.length && <EmptyState title={appliedQuery ? 'No matching messages' : 'This is where it begins'} description={appliedQuery ? 'Try another word from the conversation.' : 'Send a message, share a photo, or ask a question.'}/>}
            <div className="chat-message-log" role="log" aria-label="Messages" aria-live="polite" aria-relevant="additions text">
              {current.messages.map(message => {
                const day = dateLabel(message.created), showDay = day !== lastDay, own = message.author.id === data.user.id;
                lastDay = day;
                const conversation = message.threadId ? data.chats.find(chat => chat.id === message.threadId) : null;
                return <div key={message.id}>{showDay && <div className="chat-day-divider"><span>{day}</span></div>}<article className={`chat-message ${own ? 'own' : ''} ${message.deleted ? 'deleted' : ''}`} id={`message-${message.id}`} aria-label={`${message.author.name}, ${clock(message.created)}`}>
                  {!own && <Avatar person={message.author} size="sm"/>}
                  <div className="chat-message-main"><div className="chat-message-meta"><strong>{own ? 'You' : message.author.name}</strong><time dateTime={message.created}>{clock(message.created)}</time>{message.editedAt && <span>edited</span>}</div><div className="chat-message-bubble">{message.replyTo && <div className="chat-reply-quote"><Icon name="reply" size={14}/><div><strong>{message.replyTo.author.name}</strong><p>{message.replyTo.deleted ? 'Message deleted' : message.replyTo.body || 'Shared media or a poll'}</p></div></div>}{message.deleted ? <p className="chat-deleted-label">Message deleted</p> : <>{message.body && <p className="chat-message-body">{message.body}</p>}{message.media && <MediaGallery media={[message.media]}/>}{message.poll && <PollView poll={message.poll}/>}</>}</div>
                    {!message.deleted && <div className="chat-message-bottom">{message.reactions.length > 0 && <div className="chat-message-reactions">{message.reactions.map(reaction => <button key={reaction.emoji} aria-pressed={reaction.mine} aria-label={`${reactions.find(item => item.emoji === reaction.emoji)?.label ?? reaction.emoji}: ${reaction.count}, ${reaction.mine ? 'remove your reaction' : 'add your reaction'}`} onClick={() => void react(message, reaction.emoji)}><span aria-hidden="true">{reaction.emoji}</span>{reaction.count}</button>)}</div>}<div className="chat-message-actions"><button className="chat-icon-button" aria-label={`Reply to ${own ? 'your' : `${message.author.name}’s`} message`} onClick={() => reply(message)}><Icon name="reply" size={16}/></button><button className="chat-icon-button" aria-label="React to message" onClick={() => reactionDialog(message)}><Icon name="heart" size={16}/></button>{current.chat.kind === 'group' && !message.threadId && <button className="chat-icon-button" aria-label="Start a conversation from this message" onClick={() => thread(message)}><Icon name="thread" size={16}/></button>}<button className="chat-icon-button" aria-label="Message options" onClick={() => options(message)}><Icon name="more" size={17}/></button></div></div>}
                    {message.threadId && <Link className="chat-message-thread" to={`/chats/${encodeURIComponent(message.threadId)}`}><Icon name="thread" size={16}/><span>{conversation?.title ?? 'Open conversation'}</span>{(conversation?.unreadCount ?? 0) > 0 && <span className="unread-count">{conversation?.unreadCount}</span>}<Icon name="arrow" size={14}/></Link>}
                    {own && !message.deleted && <span className="chat-delivery"><Icon name="check" size={13}/>{message.delivery === 'read' ? 'Read' : 'Sent'}</span>}
                  </div>
                </article></div>;
            })}
            </div>
          </div>
          <div className="chat-typing" role="status" aria-live="polite">{current.typing.length > 0 && <><span className="typing-dots" aria-hidden="true"><i /><i /><i /></span>{current.typing.slice(0, 2).map(person => person.name.split(' ')[0]).join(' and ')}{current.typing.length > 2 ? ' and others are' : current.typing.length === 1 ? ' is' : ' are'} typing…</>}</div>
          <form className="chat-composer" onSubmit={event => void send(event)}>
            {replyMessage && <div className="chat-composer-reply"><Icon name="reply" size={17}/><div><strong>Replying to {replyMessage.author.name}</strong><p>{replyMessage.body || 'Shared media or a poll'}</p></div><button type="button" className="chat-icon-button" aria-label="Cancel reply" onClick={() => updateDraft({ reply: null })}><Icon name="close" size={18}/></button></div>}
            {draft.file && <div className="chat-composer-file">{previewUrl && (draft.file.type.startsWith('video/') ? <video src={previewUrl} preload="metadata" muted aria-label="Selected video preview"/> : <img src={previewUrl} alt="Selected attachment preview"/>)}<div><strong>{draft.file.name}</strong><small>{(draft.file.size / 1024 / 1024).toFixed(1)} MB · Ready to share</small></div><button type="button" className="chat-icon-button" aria-label="Remove attachment" disabled={sending} onClick={() => updateDraft({ file: null })}><Icon name="close" size={18}/></button></div>}
            <label className="sr-only" htmlFor="chat-message-input">Message {current.chat.title}</label><textarea id="chat-message-input" ref={composer} value={draft.text} maxLength={4000} rows={2} disabled={sending} placeholder={draft.reply ? 'Add your reply…' : 'Say a little hello…'} onChange={event => textChanged(event.target.value)} onBlur={() => { if (chatId)
            void api(`/api/chats/${encodeURIComponent(chatId)}/typing`, { typing: false }).catch(() => undefined); }} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            void send();
        } }}/>
            <div className="chat-composer-tools"><input hidden type="file" ref={fileInput} accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; if (!file)
            return; if (file.size > 25 * 1024 * 1024) {
            toast('Keep photos and videos under 25 MB.');
            return;
        } updateDraft({ file }); }}/><div><button className="chat-icon-button" type="button" aria-label="Attach a photo or video" disabled={sending} onClick={() => fileInput.current?.click()}><Icon name="photo" size={20}/></button><button className="chat-icon-button" type="button" aria-label="Create a poll" disabled={sending || !online} onClick={() => open('Let’s decide together', <ChatAccessBoundary chatId={current.chat.id}><PollComposer chatId={current.chat.id} onDone={onChanged}/></ChatAccessBoundary>)}><Icon name="poll" size={20}/></button><span className="chat-compose-hint">Shift + Enter for a new line</span></div><Button type="submit" disabled={sending || !online || (!draft.text.trim() && !draft.file)}>{sending ? 'Sending…' : 'Send'}<Icon name="send" size={17}/></Button></div>
          </form>
        </>}
      </section>
    </div>
  </div>;
}
