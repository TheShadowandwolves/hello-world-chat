import {useEffect, useState, type FormEvent, type ReactNode} from 'react';
import {Link, NavLink, Route, Routes, useLocation, useNavigate} from 'react-router-dom';
import {useHwc} from '../state/HwcContext';
import {Avatar, Button, Field, Icon} from './ui';
import {InviteForm} from './InviteForm';
import {PostComposer} from '../features/feed/PostComposer';
import FeedPage from '../features/feed/FeedPage';
import ChatsPage from '../features/chat/ChatsPage';
import ConversationsPage from '../features/conversations/ConversationsPage';
import ConnectionsPage from '../features/connections/ConnectionsPage';
import ProfilePage from '../features/profile/ProfilePage';

const navigation = [
  {to:'/', name:'Home', icon:'feed'},
  {to:'/chats', name:'Chats', icon:'chat'},
  {to:'/conversations', name:'Conversations', icon:'thread'},
  {to:'/connections', name:'Circles and connections', icon:'people'},
];

function Count({count}: {count:number}) {
  return count > 0 ? <span className="hwc-nav-count" aria-hidden="true">{count > 99 ? '99+' : count}</span> : null;
}

export function NavigationShell({activity}: {activity:ReactNode}) {
  const {data, open, online} = useHwc();
  const location = useLocation(), navigate = useNavigate();
  const query = new URLSearchParams(location.search).get('q') || '';
  const [search, setSearch] = useState(query);
  useEffect(() => setSearch(query), [query]);
  const unread = data.chats.reduce((total, chat) => total + Math.max(0, chat.unreadCount), 0);
  const invite = () => open('Invite your people', <InviteForm/>);
  function find(event:FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams(location.pathname === '/' ? location.search : '');
    if (search.trim()) params.set('q', search.trim()); else params.delete('q');
    navigate(`/${params.size ? '?' + params.toString() : ''}`);
  }
  const feedRoute = location.pathname === '/';
  const chatRoute = location.pathname.startsWith('/chats');
  return <div className="hwc-shell">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="hwc-topbar">
      <div className="hwc-topbar-inner">
        <Link to="/" className="hwc-wordmark" aria-label="HWC home"><img src="/assets/mark.svg" alt=""/><span>hwc<span className="hwc-wordmark-dot">.</span></span></Link>
        <form className="hwc-search" role="search" onSubmit={find}><Icon name="search" size={17}/><input aria-label="Search updates" placeholder="Search" value={search} onChange={event => setSearch(event.target.value)}/><button type="submit" aria-label="Search updates"><Icon name="arrow" size={16}/></button></form>
        <nav className="hwc-top-navigation" aria-label="Main navigation">
          {navigation.map(item => <NavLink className="hwc-nav-icon hwc-desktop-nav" key={item.to} to={item.to} end={item.to === '/'} title={item.name} aria-label={item.to === '/chats' && unread ? `Chats, ${unread} unread messages` : item.name}><Icon name={item.icon} size={24}/>{item.to === '/chats' && <Count count={unread}/>}</NavLink>)}
          <button className="hwc-nav-icon hwc-mobile-action" onClick={() => open('Search updates', <SearchUpdates initial={query}/>)} title="Search" aria-label="Search updates"><Icon name="search" size={23}/></button>
          <button className="hwc-nav-icon" onClick={() => open('Create a post', <PostComposer/>)} title="Create a post" aria-label="Create a post"><Icon name="create" size={24}/></button>
          <button className="hwc-nav-icon" onClick={() => open('Activity', activity)} title="Activity" aria-label={`Activity${data.unreadNotifications ? `, ${data.unreadNotifications} unread` : ''}`}><Icon name="heart" size={24}/><Count count={data.unreadNotifications}/></button>
          <button className="hwc-nav-icon hwc-mobile-action" onClick={invite} title="Invite someone" aria-label="Invite someone with a link or QR code"><Icon name="qr" size={23}/></button>
          <NavLink to="/profile" className="hwc-nav-profile hwc-desktop-nav" title="Your profile and settings" aria-label="Your profile and settings"><Avatar person={data.user} size="sm"/></NavLink>
        </nav>
      </div>
    </header>
    {!online && <div className="offline-banner" role="status"><Icon name="wifi" size={16}/>Connection paused. Your messages will catch up when you’re back.</div>}
    <main id="main-content" className={`hwc-route ${feedRoute ? 'hwc-route-feed' : ''} ${chatRoute ? 'hwc-route-chat' : ''}`} tabIndex={-1}>
      <Routes>
        <Route path="/" element={<FeedPage/>}/>
        <Route path="/chats" element={<ChatsPage/>}/>
        <Route path="/chats/:chatId" element={<ChatsPage/>}/>
        <Route path="/conversations" element={<ConversationsPage/>}/>
        <Route path="/connections" element={<ConnectionsPage/>}/>
        <Route path="/profile" element={<ProfilePage/>}/>
        <Route path="/profile/:personId" element={<ProfilePage/>}/>
        <Route path="*" element={<div className="empty-state"><h1>This page is unavailable.</h1><Link to="/">Back to your feed</Link></div>}/>
      </Routes>
    </main>
    <nav className="hwc-bottom-navigation" aria-label="Mobile navigation">
      {navigation.map(item => <NavLink className="hwc-nav-icon" key={item.to} to={item.to} end={item.to === '/'} aria-label={item.to === '/chats' && unread ? `Chats, ${unread} unread messages` : item.name}><Icon name={item.icon} size={24}/>{item.to === '/chats' && <Count count={unread}/>}</NavLink>)}
      <NavLink to="/profile" className="hwc-nav-profile" aria-label="Your profile and settings"><Avatar person={data.user} size="sm"/></NavLink>
    </nav>
  </div>;
}

function SearchUpdates({initial}: {initial:string}) {
  const {close} = useHwc(), navigate = useNavigate(), location = useLocation();
  const [query, setQuery] = useState(initial);
  function submit(event:FormEvent) {
    event.preventDefault();
    const params = new URLSearchParams(location.pathname === '/' ? location.search : '');
    if (query.trim()) params.set('q', query.trim()); else params.delete('q');
    navigate(`/${params.size ? '?' + params.toString() : ''}`);
    close();
  }
  return <form className="form-stack" onSubmit={submit}><Field label="Search updates"><input autoFocus value={query} onChange={event => setQuery(event.target.value)} placeholder="Find a person or a moment"/></Field><Button type="submit"><Icon name="search"/>Search</Button></form>;
}
