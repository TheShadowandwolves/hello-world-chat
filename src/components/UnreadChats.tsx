import { Link } from 'react-router-dom';
import type { Chat } from '../lib/types';
import { useHwc } from '../state/HwcContext';
import { Avatar, Icon } from './ui';
import './feed-widgets.css';

function UnreadChat({ chat, userId }: { chat: Chat; userId: string }) {
    const person = chat.kind === 'private' ? chat.members.find(member => member.id !== userId) : undefined;
    const name = person?.name || chat.title;
    const kind = chat.kind === 'group' ? 'group chat' : chat.kind === 'thread' ? 'conversation' : 'chat';

    return <li>
        <Link className="hwc-feed-unread-chat" to={`/chats/${encodeURIComponent(chat.id)}`} aria-label={`${name}, ${chat.unreadCount} unread ${chat.unreadCount === 1 ? 'message' : 'messages'}, open ${kind}`} title={name}>
            <span className="hwc-feed-unread-portrait">
                {person ? <Avatar person={person} size="lg"/> : <span className={`hwc-feed-chat-portrait tone-${chat.color || 'purple'}`} aria-hidden="true">
                    {chat.photo ? <img src={chat.photo.url} alt=""/> : <Icon name={chat.kind === 'thread' ? 'thread' : 'people'} size={27}/>}
                </span>}
                <span className="hwc-feed-unread-badge" aria-hidden="true">{chat.unreadCount > 99 ? '99+' : chat.unreadCount}</span>
            </span>
            <span className="hwc-feed-unread-name">{name}</span>
        </Link>
    </li>;
}

export function UnreadChats() {
    const { data } = useHwc();
    const chats = data.chats.filter(chat => chat.unreadCount > 0);

    return <section className="hwc-feed-unread" aria-label="Unread messages">
        <div className="hwc-feed-widget-heading">
            <h2>Unread messages</h2>
            <Link to="/chats">All chats<Icon name="chevron" size={14}/></Link>
        </div>
        {chats.length ? <ul className="hwc-feed-unread-list">{chats.map(chat => <UnreadChat key={chat.id} chat={chat} userId={data.user.id}/>)}</ul> : <p className="hwc-feed-unread-empty">You’re all caught up on messages.</p>}
    </section>;
}
