import { Link, useSearchParams } from 'react-router-dom';
import { useHwc } from '../state/HwcContext';
import { InviteForm } from './InviteForm';
import { Avatar, Icon } from './ui';
import './feed-widgets.css';

export function FeedSidebar() {
    const { data, open } = useHwc();
    const [params, setParams] = useSearchParams();
    const selected = params.get('circle');
    const ownPosts = params.get('view') === 'mine';
    const circles = [...new Set(data.contacts.map(contact => contact.category))];

    function filter(circle: string | null) {
        setParams(previous => {
            const next = new URLSearchParams(previous);
            if (circle === null) next.delete('circle');
            else next.set('circle', circle);
            next.delete('view');
            return next;
        });
    }

    return <aside className="hwc-feed-sidebar" aria-label="Invitations and your circles">
        <div className="hwc-feed-account">
            <Link to="/profile" className="hwc-feed-account-person"><Avatar person={data.user}/><strong>{data.user.name}</strong></Link>
            <button className="hwc-feed-invite-link" onClick={() => open('Invite your people', <InviteForm/>)} aria-label="Create an invitation link or QR code"><Icon name="qr" size={18}/><span>Invite</span></button>
        </div>
        <section className="hwc-feed-circles" aria-labelledby="hwc-feed-circles-title">
            <div className="hwc-feed-widget-heading"><h2 id="hwc-feed-circles-title">Your circles</h2><Link to="/connections">Manage</Link></div>
            <div className="hwc-feed-circle-list" role="group" aria-label="Filter posts by your circles">
                <button className={`hwc-feed-circle ${selected === null && !ownPosts ? 'active' : ''}`} aria-pressed={selected === null && !ownPosts} onClick={() => filter(null)}>
                    <span className="hwc-feed-circle-mark" aria-hidden="true"><Icon name="people" size={20}/></span>
                    <span className="hwc-feed-circle-copy"><strong>All connections</strong><small>{data.contacts.length} {data.contacts.length === 1 ? 'person' : 'people'}</small></span>
                    <Icon name="chevron" size={16}/>
                </button>
                {circles.map(circle => {
                    const count = data.contacts.filter(contact => contact.category === circle).length;
                    return <button key={circle} className={`hwc-feed-circle ${selected === circle ? 'active' : ''}`} aria-pressed={selected === circle} onClick={() => filter(circle)}>
                        <span className="hwc-feed-circle-mark" aria-hidden="true">{circle.slice(0, 1).toUpperCase()}</span>
                        <span className="hwc-feed-circle-copy"><strong>{circle}</strong><small>{count} {count === 1 ? 'person' : 'people'}</small></span>
                        <Icon name="chevron" size={16}/>
                    </button>;
                })}
            </div>
            {!circles.length && <p className="hwc-feed-circles-empty">Invite someone to start your first circle.</p>}
        </section>
        <p className="hwc-feed-sidebar-note"><Icon name="lock" size={13}/>Shared with the people you choose.</p>
    </aside>;
}
