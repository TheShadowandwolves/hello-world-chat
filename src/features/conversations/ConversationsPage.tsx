import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, Avatar, EmptyState } from '../../components/ui';
import { relative } from '../../lib/format';
import { useHwc } from '../../state/HwcContext';
import '../chat/chat.css';
export default function ConversationsPage() {
    const { data } = useHwc();
    const [search, setSearch] = useState('');
    const [onlyUnread, setOnlyUnread] = useState(false);
    const conversations = data.chats.filter(chat => chat.kind === 'thread');
    const visible = conversations.filter(chat => (!onlyUnread || chat.unreadCount > 0)
        && `${chat.title} ${chat.latest?.body ?? ''}`.toLowerCase().includes(search.toLowerCase()));
    const unread = conversations.filter(chat => chat.unreadCount > 0).length;
    return <div className="conversations-page">
    <header className="chat-page-heading">
      <div><p className="page-eyebrow">Follow a thought</p><h1>Conversations</h1>
        <p>More room for the things worth talking about.</p></div>
      <span className="conversation-heading-mark" aria-hidden="true"><Icon name="thread" size={32}/></span>
    </header>
    <div className="conversation-intro">
      <Icon name="thread" size={22}/>
      <p>A conversation starts with a message or post. It stays connected to the original, and everyone in its audience can join in.</p>
      <Link to="/chats" className="text-link">Go to chats <Icon name="arrow" size={16}/></Link>
    </div>
    <div className="conversation-controls">
      <div className="chat-filter-tabs" aria-label="Conversation filter">
        <button className={!onlyUnread ? 'active' : ''} onClick={() => setOnlyUnread(false)} aria-pressed={!onlyUnread}>All <span>{conversations.length}</span></button>
        <button className={onlyUnread ? 'active' : ''} onClick={() => setOnlyUnread(true)} aria-pressed={onlyUnread}>Unread <span>{unread}</span></button>
      </div>
      <label className="chat-search"><Icon name="search" size={18}/><span className="sr-only">Search conversations</span><input type="search" placeholder="Find a conversation" value={search} onChange={event => setSearch(event.target.value)}/></label>
    </div>
    <div className="conversation-list">
      {visible.map(chat => {
            const group = data.groups.find(item => item.id === chat.group_id);
            return <Link to={`/chats/${encodeURIComponent(chat.id)}`} className="conversation-row" key={chat.id}>
          <span className="conversation-symbol"><Icon name="thread" size={24}/></span>
          <div className="conversation-row-body">
            <p className="conversation-origin"><Icon name={group ? 'people' : 'feed'} size={14}/>{group ? group.name : 'From a shared post'}</p>
            <h2>{chat.title}{chat.unreadCount > 0 && <span className="unread-count" aria-label={`${chat.unreadCount} unread messages`}>{chat.unreadCount}</span>}</h2>
            <p className="conversation-preview">{chat.latest?.own ? 'You: ' : ''}{chat.latest?.body || 'Be the first to add a thought.'}</p>
            <div className="conversation-row-footer"><div className="conversation-people" aria-label={`${chat.memberCount} participants`}>{chat.members.slice(0, 4).map(person => <Avatar key={person.id} person={person} size="sm"/>)}</div><span>{chat.source_type === 'post' ? 'Original post audience' : `${chat.memberCount} group members`}</span></div>
          </div>
          <div className="conversation-row-end">{chat.latest && <time dateTime={chat.latest.created}>{relative(chat.latest.created)}</time>}<Icon name="arrow" size={20}/></div>
        </Link>;
        })}
      {!visible.length && <EmptyState title={search ? 'No matching conversations' : onlyUnread ? 'All caught up' : 'Give a thought its own space'} description={search ? 'Try a different name or a word from the conversation.' : onlyUnread ? 'There are no unread conversations right now.' : 'Open a group message or a feed post and choose Start a conversation.'}><Link className="text-link" to={conversations.length ? '/chats' : '/'}>{conversations.length ? 'Open chats' : 'Explore your feed'}<Icon name="arrow" size={16}/></Link></EmptyState>}
    </div>
  </div>;
}
