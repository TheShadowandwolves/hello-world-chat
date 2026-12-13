import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, uploadMedia } from '../../lib/api';
import type { Preferences, Theme } from '../../lib/types';
import { useHwc } from '../../state/HwcContext';
import { Avatar, Button, EmptyState, ErrorNotice, Field, Icon, PageHeading } from '../../components/ui';
import { PostCard } from '../feed/PostCard';
const messageOf = (error: unknown) => error instanceof Error ? error.message : 'Something went wrong. Please try again.';
const notificationOptions: {
    key: keyof Preferences['notifications'];
    label: string;
    description: string;
}[] = [
    { key: 'messages', label: 'Private messages', description: 'A new hello in your one-to-one chats.' },
    { key: 'groupActivity', label: 'Group activity', description: 'New messages in your shared group chats.' },
    { key: 'conversations', label: 'Conversation replies', description: 'Replies in discussions from messages and posts.' },
    { key: 'comments', label: 'Comments', description: 'Someone adds a thought to your post.' },
    { key: 'reactions', label: 'Likes and reactions', description: 'A little appreciation for your posts or messages.' },
    { key: 'connections', label: 'Connections', description: 'An invitation is accepted and your circle grows.' },
];
function ProfileEditor() {
    const { data, refresh, toast } = useHwc();
    const user = data.user;
    const [name, setName] = useState(user.name);
    const [bio, setBio] = useState(user.bio);
    const [visibility, setVisibility] = useState<'connections' | 'private'>(user.profileVisibility || 'connections');
    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(null);
    const [removePhoto, setRemovePhoto] = useState(false);
    const [dirty, setDirty] = useState(false);
    const uploadedPhoto = useRef<{file:File;id:string}|null>(null);
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => { if (!dirty) {setName(user.name); setBio(user.bio); setVisibility(user.profileVisibility || 'connections');} }, [user.name, user.bio, user.profileVisibility, dirty]);
    useEffect(() => { if (!file) {
        setPreview(null);
        return;
    } const url = URL.createObjectURL(file); setPreview(url); return () => URL.revokeObjectURL(url); }, [file]);
    function chooseFile(selected: File | undefined) {
        setError('');
        if (!selected)
            return;
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type)) {
            setError('Choose a JPEG, PNG or WebP photo.');
            return;
        }
        if (selected.size > 25 * 1024 * 1024) {
            setError('Choose a photo smaller than 25 MB.');
            return;
        }
        setFile(selected);
        setRemovePhoto(false);
        uploadedPhoto.current = null;
        setDirty(true);
    }
    async function submit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setPending(true);
        setError('');
        try {
            if (!name.trim())
                throw new Error('Add the name you want your people to see.');
            const body: {
                name: string;
                bio: string;
                profileVisibility: 'connections' | 'private';
                photoMediaId?: string | null;
            } = { name: name.trim(), bio: bio.trim(), profileVisibility: visibility };
            if (file) {
                if (uploadedPhoto.current?.file !== file) uploadedPhoto.current = {file,id:(await uploadMedia(file, false)).id};
                body.photoMediaId = uploadedPhoto.current.id;
            }
            else if (removePhoto)
                body.photoMediaId = null;
            await api('/api/profile', body);
            await refresh();
            setFile(null);
            setRemovePhoto(false);
            uploadedPhoto.current = null;
            setDirty(false);
            toast('Your profile is updated.');
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPending(false);
        }
    }
    return <form className="settings-section" onSubmit={event => void submit(event)}>
    <div className="section-heading"><h2>Make yourself at home.</h2><p className="muted">A name, a photo, a little about you.</p></div>
    <div className="profile-photo-edit">
      {preview ? <img src={preview} alt="Your selected profile photo" className="profile-photo-preview"/> : !removePhoto ? <Avatar person={user} size="lg"/> : <Avatar person={{ ...user, photo: null }} size="lg"/>}
      <div><Field label="Profile photo" hint="JPEG, PNG or WebP, up to 25 MB."><input type="file" accept="image/jpeg,image/png,image/webp" disabled={pending} onChange={event => chooseFile(event.target.files?.[0])}/></Field>
      {(file || user.photo) && !removePhoto && <Button type="button" variant="ghost" disabled={pending} onClick={() => { setFile(null); setRemovePhoto(true); uploadedPhoto.current=null; setDirty(true); }}>Remove photo</Button>}
      {removePhoto && <p className="muted">Your photo will be removed when you save.</p>}</div>
    </div>
    <Field label="Your name"><input value={name} onChange={event => {setName(event.target.value);setDirty(true);}} autoComplete="name" maxLength={60} required disabled={pending}/></Field>
    <Field label="A little about you" hint={`${bio.length}/160 characters`}><textarea value={bio} onChange={event => {setBio(event.target.value);setDirty(true);}} maxLength={160} rows={3} disabled={pending} placeholder="The things that make you, you."/></Field>
    <Field label="Profile details" hint="Post audiences stay separate. Your name still identifies your messages and shared posts."><select value={visibility} onChange={event => {setVisibility(event.target.value as 'connections' | 'private');setDirty(true);}} disabled={pending}><option value="connections">Visible to my connections</option><option value="private">Keep my photo and bio private</option></select></Field>
    {dirty&&<p className="muted small">You have unsaved profile changes.</p>}
    {error && <ErrorNotice message={error}/>}
    <div className="form-actions"><Button type="submit" disabled={pending}><Icon name="check"/>{pending ? 'Saving…' : 'Save profile'}</Button></div>
  </form>;
}
function SettingsPanel() {
    const { data, refresh, toast, logout } = useHwc();
    const [pending, setPending] = useState<string | null>(null);
    const [error, setError] = useState('');
    const preferences = data.preferences;
    async function savePreference(body: {
        theme?: Theme;
        notifications?: Partial<Preferences['notifications']>;
        adultOptIn?: boolean;
    }, key: string) {
        setPending(key);
        setError('');
        try {
            await api('/api/preferences', body);
            await refresh();
            toast('Preference saved.');
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPending(null);
        }
    }
    async function unblock(id: string) {
        setPending(id);
        setError('');
        try {
            await api('/api/blocks', { target: id, unblock: true });
            await refresh();
            toast('Person unblocked.');
        }
        catch (error) {
            setError(messageOf(error));
        }
        finally {
            setPending(null);
        }
    }
    async function signOut() {
        setPending('logout');
        setError('');
        try {
            await logout();
        }
        catch (error) {
            setError(messageOf(error));
            setPending(null);
        }
    }
    const disabled = pending !== null;
    return <div className="profile-settings">
    {error && <ErrorNotice message={error}/>}
    <section className="panel settings-section" aria-labelledby="appearance-title">
      <div className="section-heading"><h2 id="appearance-title">A comfortable view.</h2><p className="muted">Choose how HWC feels on your screen.</p></div>
      <div className="segmented theme-options" aria-label="Appearance">{([{ value: 'light', label: 'Light', icon: 'sun' }, { value: 'dark', label: 'Dark', icon: 'moon' }, { value: 'system', label: 'System', icon: 'monitor' }] as const).map(theme => <button key={theme.value} type="button" aria-pressed={preferences.theme === theme.value} className={preferences.theme === theme.value ? 'active' : ''} disabled={disabled} onClick={() => void savePreference({ theme: theme.value }, 'theme')}><Icon name={theme.icon}/>{theme.label}</button>)}</div>
      {pending === 'theme' && <p className="muted" role="status">Saving appearance…</p>}
    </section>
    <section className="panel settings-section" aria-labelledby="notification-title">
      <div className="section-heading"><h2 id="notification-title">A little less noise.</h2><p className="muted">Choose which new activity appears in your HWC notifications.</p></div>
      {notificationOptions.map(option => <label className="setting-row" key={option.key}><span><strong>{option.label}</strong><span className="muted setting-description">{option.description}</span></span><input type="checkbox" role="switch" className="toggle" checked={preferences.notifications[option.key]} disabled={disabled} onChange={event => void savePreference({ notifications: { [option.key]: event.target.checked } }, option.key)}/></label>)}
      <p className="muted small">These settings control new in-app notifications. Device push notifications are not connected.</p>
    </section>
    <section className="panel settings-section" aria-labelledby="privacy-title">
      <div className="section-heading"><h2 id="privacy-title">Your space. Your boundaries.</h2><p className="muted">Sharing audiences are checked by the server, including private photos and videos.</p></div>
      <label className="setting-row"><span><strong>Adult-restricted content</strong><span className="muted setting-description">Off by default. Requires trusted adult verification and your explicit opt-in.</span></span><input type="checkbox" role="switch" className="toggle" checked={preferences.adultOptIn} disabled={disabled || !data.user.adultVerified} onChange={event => void savePreference({ adultOptIn: event.target.checked }, 'adult')}/></label>
      {!data.user.adultVerified && <div className="notice"><Icon name="lock"/><p>This account cannot enable adult content. A birthday or checkbox is not age verification. No trusted age-assurance service is connected in this local app.</p></div>}
      <div className="notice"><Icon name="shield"/><p>This local app has no automatic content moderation or staffed report service. Reports are saved for local review. Real child accounts or adult sharing need trusted age assurance, moderation and reviewed policies before launch. Messages are not end-to-end encrypted.</p></div>
    </section>
    <section className="panel settings-section" aria-labelledby="blocked-title">
      <div className="section-heading"><h2 id="blocked-title">Blocked people</h2><p className="muted">Unblocking restores access wherever current relationships and group permissions allow it.</p></div>
      {data.blocked.length ? <div className="person-list">{data.blocked.map(person => <div className="person-row" key={person.id}><Avatar person={person} size="sm"/><strong className="person-name">{person.name}</strong><Button variant="secondary" disabled={disabled} onClick={() => void unblock(person.id)}>{pending === person.id ? 'Unblocking…' : 'Unblock'}</Button></div>)}</div> : <p className="muted">You have not blocked anyone. Manage a connection to block them.</p>}
    </section>
    <section className="panel settings-section" aria-labelledby="account-title"><h2 id="account-title">Your account</h2><div><span className="label">Signed in as</span><p className="account-email">{data.user.email}</p></div><Button variant="secondary" onClick={() => void signOut()} disabled={disabled}><Icon name="logout"/>{pending === 'logout' ? 'Signing out…' : 'Sign out'}</Button></section>
  </div>;
}
export function ProfilePage() {
    const { personId } = useParams<{
        personId: string;
    }>();
    const { data, refresh, toast } = useHwc();
    const navigate = useNavigate();
    const [pending, setPending] = useState(false);
    const [error, setError] = useState('');
    const own = !personId || personId === 'self' || personId === data.user.id;
    const person = own ? data.user : data.contacts.find(contact => contact.id === personId);
    const posts = person ? data.posts.filter(post => post.author.id === person.id) : [];
    async function message() {
        if (!person || own)
            return;
        setPending(true);
        setError('');
        try {
            const chat = await api<{
                id: string;
            }>('/api/chats', { kind: 'private', members: [person.id] });
            await refresh();
            navigate(`/chats/${encodeURIComponent(chat.id)}`);
        }
        catch (error) {
            setError(messageOf(error));
            toast('Could not open this chat.');
        }
        finally {
            setPending(false);
        }
    }
    if (!person)
        return <EmptyState title="This profile is not available." description="You can view the permitted profiles of your connected people. This connection may have changed."><Link to="/connections" className="button button-secondary">Go to connections</Link></EmptyState>;
    const privateDetails = !own && person.profileVisibility === 'private';
    return <div className="profile-page">
    <PageHeading eyebrow={own ? 'YOUR LITTLE CORNER' : 'A FAMILIAR FACE'} title={own ? 'Make it yours.' : person.name} description={own ? 'Your profile, your preferences, your peace of mind.' : 'The moments and details this person shares with you.'} action={!own ? <Button onClick={() => void message()} disabled={pending}><Icon name="chat"/>{pending ? 'Opening…' : 'Send a message'}</Button> : undefined}/>
    {error && <ErrorNotice message={error}/>}
    <section className="profile-cover panel"><div className="profile-identity"><Avatar person={privateDetails ? { ...person, photo: null } : person} size="lg"/><div><h2>{person.name}</h2>{!privateDetails && person.bio && <p>{person.bio}</p>}<span className="chip"><Icon name={own ? 'lock' : 'people'} size={14}/>{own ? 'Your profile' : data.contacts.find(contact => contact.id === person.id)?.category || 'Connected'}</span></div></div>{privateDetails && <p className="muted">This person keeps their profile photo and bio private. Their posts keep the audience chosen for each moment.</p>}</section>
    {own ? <div className="settings-layout"><section className="panel"><ProfileEditor /></section><SettingsPanel /></div> : <section className="profile-posts" aria-label="Shared posts"><div className="section-heading"><h2>Moments shared with you</h2><p className="muted">Recent posts you are allowed to see.</p></div>{posts.length ? <div className="feed-list">{posts.map(post => <PostCard key={post.id} post={post}/>)}</div> : <EmptyState title="A little quiet here." description="New moments shared with you will appear here. Private posts and restricted content stay private."/>}<Link to="/" className="text-link">Open your feed <Icon name="arrow" size={16}/></Link></section>}
  </div>;
}
export default ProfilePage;
