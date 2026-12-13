import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { api } from './lib/api';
import type { Bootstrap, Session, Person, Theme } from './lib/types';
import { HwcContext, useHwc } from './state/HwcContext';
import { Avatar, Button, Icon, Field, ErrorNotice } from './components/ui';
import { ErrorBoundary } from './components/ErrorBoundary';







import AuthPage from './features/auth/AuthPage';
import { relative } from './lib/format';
import {LatestResult} from './lib/latest';
import {NavigationShell} from './components/NavigationShell';
function useTheme(theme: Theme) { useEffect(() => { const media = matchMedia('(prefers-color-scheme: dark)'), apply = () => { document.documentElement.dataset.theme = theme === 'system' ? (media.matches ? 'dark' : 'light') : theme; }; apply(); media.addEventListener('change', apply); return () => media.removeEventListener('change', apply); }, [theme]); }
export default function App() {
    const [data, setData] = useState<Bootstrap | null>(null), [session, setSession] = useState<Session | null>(null), [loading, setLoading] = useState(true), [failure, setFailure] = useState(''), [revision, setRevision] = useState(0), [online, setOnline] = useState(navigator.onLine), [notice, setNotice] = useState(''), [modal, setModal] = useState<{
        title: string;
        content: ReactNode;
        key: number;
    } | null>(null);
    const signedIn = Boolean(data);
    const dialog = useRef<HTMLDialogElement>(null), noticeTimer = useRef<ReturnType<typeof setTimeout> | null>(null), authVersion = useRef(0),refreshLoader=useRef(new LatestResult<Bootstrap>()),modalSerial=useRef(0);
    const toast = useCallback((message: string) => { setNotice(message); if (noticeTimer.current)
        clearTimeout(noticeTimer.current); noticeTimer.current = setTimeout(() => setNotice(''), 5000); }, []);
    const refresh=useCallback(async()=>{const version=authVersion.current;await refreshLoader.current.run(()=>api<Bootstrap>('/api/bootstrap'),result=>{if(version===authVersion.current){setData(result);setRevision(n=>n+1);}});},[]);
    const logout = useCallback(async () => { await api('/api/logout', {}); refreshLoader.current.invalidate(); authVersion.current++; setData(null); setModal(null); }, []);
    const open = useCallback((title: string, content: ReactNode) => setModal({ title, content, key: ++modalSerial.current }), []), close = useCallback(() => setModal(null), []);
    useTheme(data?.preferences.theme || 'system');
    useEffect(() => { let active = true; async function load() { try {
        const result = await api<Session>('/api/session');
        if (!active)
            return;
        setSession(result);
        if (result.user)
            await refresh();
    }
    catch (e) {
        if (active)
            setFailure(e instanceof Error ? e.message : 'Cannot reach HWC.');
    }
    finally {
        if (active)
            setLoading(false);
    } } void load(); const unauthorized = () => { refreshLoader.current.invalidate(); authVersion.current++; setData(null); setModal(null); }; window.addEventListener('hwc:unauthorized', unauthorized); return () => { active = false; window.removeEventListener('hwc:unauthorized', unauthorized); }; }, [refresh]);
    useEffect(() => { if (!signedIn)
        return; const events = new EventSource('/api/events'); let timer: ReturnType<typeof setTimeout>; events.onopen = () => {setOnline(true);void refresh().catch(()=>setOnline(false));}; events.onerror = () => setOnline(false); events.addEventListener('change', () => { clearTimeout(timer); timer = setTimeout(() => { void refresh().catch(() => setOnline(false)); }, 120); }); const offline = () => setOnline(false); window.addEventListener('offline', offline); return () => { clearTimeout(timer); events.close(); window.removeEventListener('offline', offline); }; }, [signedIn, refresh]);
    useEffect(() => { if (modal)
        dialog.current?.showModal();
    else
        dialog.current?.close(); }, [modal]);
    if (loading)
        return <div className="app-loading"><img src="/assets/mark.svg" alt="HWC"/><p>Finding your people…</p></div>;
    if (failure)
        return <div className="fatal-error"><h1>A little connection trouble.</h1><p>{failure}</p><Button onClick={() => location.reload()}>Try again</Button></div>;
    if (!data)
        return <AuthPage ready={refresh} demoEnabled={session?.demoEnabled ?? false} minimumAge={session?.minimumAge ?? 13}/>;
    return <ErrorBoundary><HwcContext.Provider value={{ data, refresh, toast, open, close, online, revision, logout }}><NavigationShell activity={<NotificationCenter/>}/><InviteAcceptance /><dialog ref={dialog} className="modal" onCancel={close} onClose={() => { if (modal)
        setModal(null); }} aria-labelledby="modal-title"><header className="modal-header"><h2 id="modal-title">{modal?.title}</h2><button className="icon-button" onClick={close} aria-label="Close dialog"><Icon name="close"/></button></header><div key={modal?.key} className="modal-content"><HwcContext.Provider value={{data,refresh,toast,open,close:()=>setModal(current=>current?.key===modal?.key?null:current),online,revision,logout}}>{modal?.content}</HwcContext.Provider></div></dialog><div role="status" aria-live="polite" className={`toast ${notice ? 'visible' : ''}`}>{notice}</div></HwcContext.Provider></ErrorBoundary>;
}
function NotificationCenter() { const { data, refresh, toast, close } = useHwc(), navigate = useNavigate(), [busy, setBusy] = useState(false); async function readAll() { setBusy(true); try {
    await api('/api/notifications/read-all', {});
    await refresh();
}
catch (e) {
    toast(e instanceof Error ? e.message : 'Could not update notifications.');
}
finally {
    setBusy(false);
} } async function visit(n: Bootstrap['notifications'][number]) { try {
    await api('/api/notifications/read', { ids: [n.id] });
    await refresh();
    close();
    navigate(n.chatId ? `/chats/${n.chatId}` : n.postId ? `/?post=${n.postId}` : '/connections');
}
catch (e) {
    toast(e instanceof Error ? e.message : 'That update is no longer available.');
} } return <div className="notification-center"><div className="notification-heading"><span className="muted small">{data.unreadNotifications} unread</span><Button variant="ghost" disabled={busy || !data.unreadNotifications} onClick={() => void readAll()}>Mark all read</Button></div>{data.notifications.length ? data.notifications.map(n => <button className={`notification-row ${n.readAt ? '' : 'unread'}`} key={n.id} onClick={() => void visit(n)}><Avatar person={n.actor}/><span><strong>{n.actor.name}</strong><span className="notification-kind">{n.title}</span><p>{n.body}</p><small>{relative(n.created)}</small></span>{!n.readAt && <span className="unread-dot"/>}</button>) : <div className="empty-state"><Icon name="bell" size={30}/><h3>A lovely kind of quiet.</h3><p>Replies, reactions and new connections will appear here.</p></div>}<Link className="text-link" to="/profile" onClick={close}>Choose which hellos reach you<Icon name="arrow" size={16}/></Link></div>; }
function InviteAcceptance() { const { open, close, refresh } = useHwc(); const checked = useRef<string | null>(null), location = useLocation(); useEffect(() => { const token = new URLSearchParams(location.search).get('invite'); if (!token || checked.current === token)
    return; checked.current = token; void api<{
    owner: Person;
    category: string;
    own: boolean;
}>(`/api/invites/${encodeURIComponent(token)}`).then(result => open('A hello, just for you.', <AcceptInvite token={token} owner={result.owner} category={result.category} own={result.own} done={async () => { await refresh(); history.replaceState(null, '', location.pathname); }}/>)).catch(e => open('This invitation needs a new hello.', <p>{e instanceof Error ? e.message : 'Invitation unavailable.'}</p>)); }, [location, open, close, refresh]); return null; }
function AcceptInvite({ token, owner, category, own, done }: {
    token: string;
    owner: Person;
    category: string;
    own: boolean;
    done: () => Promise<void>;
}) { const {close}=useHwc();const [circle, setCircle] = useState('Friends'), [busy, setBusy] = useState(false), [error, setError] = useState(''); async function accept() { setBusy(true); try {
    await api(`/api/invites/${encodeURIComponent(token)}/accept`, { category: circle });
    await done();close();
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not accept.');
}
finally {
    setBusy(false);
} } return <div className="form-stack"><div className="invite-person"><Avatar person={owner} size="lg"/><h3>{owner.name} saved you a place.</h3><p>{owner.bio}</p><span className="chip">You’ll join their {category} circle</span></div>{own ? <p className="notice">This is your invitation. Send the link to someone else to connect.</p> : <><Field label="Add them to my circle"><select value={circle} onChange={e => setCircle(e.target.value)}><option>Family</option><option>Friends</option><option>Other</option></select></Field><p className="muted small">Connecting shares only the updates you choose. It never grants access to private chats or adult content.</p>{error && <ErrorNotice message={error}/>}<Button disabled={busy} onClick={() => void accept()}>Accept invitation<Icon name="arrow"/></Button></>}</div>; }
