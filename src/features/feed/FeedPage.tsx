import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import type { Post, FeedResponse } from '../../lib/types';
import { api } from '../../lib/api';
import { useHwc } from '../../state/HwcContext';
import { Button, Icon, EmptyState } from '../../components/ui';
import { InviteForm } from '../../components/InviteForm';
import { UnreadChats } from '../../components/UnreadChats';
import { FeedSidebar } from '../../components/FeedSidebar';
import { PostCard } from './PostCard';
import './feed.css';

export default function FeedPage() {
  const { data, open, toast, revision } = useHwc();
  const [params, setParams] = useSearchParams();
  const [older, setOlder] = useState<{ revision: number; posts: Post[] }>({ revision, posts: [] });
  const [cursor, setCursor] = useState(data.feedNextCursor);
  const [busy, setBusy] = useState(false);
  const [highlight, setHighlight] = useState<{ revision: number; post: Post } | null>(null);
  const generation = useRef(0);
  const circle = params.get('circle');
  const ownPosts = params.get('view') === 'mine';
  const query = (params.get('q') || '').toLowerCase();
  const postId = params.get('post');
  const validHighlight = highlight?.revision === revision && highlight.post.id === postId ? highlight.post : null;
  const circles = [...new Set([...data.contacts.map(contact => contact.category), ...(circle ? [circle] : [])])];
  const filterOptions = [
    { value: JSON.stringify(['all']), label: 'All connections', circle: null, own: false },
    ...circles.map(category => ({ value: JSON.stringify(['circle', category]), label: category, circle: category, own: false })),
    { value: JSON.stringify(['own']), label: 'Your posts', circle: null, own: true },
  ];
  const selectedFilter = circle ? JSON.stringify(['circle', circle]) : JSON.stringify([ownPosts ? 'own' : 'all']);

  useEffect(() => {
    generation.current++;
    setOlder({ revision, posts: [] });
    setCursor(data.feedNextCursor);
    setBusy(false);
  }, [data.feedNextCursor, revision]);

  useEffect(() => {
    let active = true;
    setHighlight(null);
    if (postId) {
      void api<{ post: Post }>(`/api/posts/${encodeURIComponent(postId)}`)
        .then(({ post }) => { if (active) setHighlight({ revision, post }); })
        .catch(error => {
          if (!active) return;
          setHighlight(null);
          toast(error instanceof Error ? error.message : 'This post is no longer available.');
        });
    }
    return () => { active = false; };
  }, [postId, revision, toast]);

  const posts = useMemo(() => {
    const all = [...data.posts, ...(older.revision === revision ? older.posts : [])];
    const unique = [...new Map(all.map(post => [post.id, post])).values()];
    return unique.filter(post => {
      const author = data.contacts.find(contact => contact.id === post.author.id);
      const matchesCircle = !circle
        || author?.category === circle
        || (post.author.id === data.user.id && post.audience.type === 'category' && post.audience.category === circle);
      return matchesCircle && (!ownPosts || post.author.id === data.user.id) && (!query || `${post.body} ${post.author.name} ${post.poll?.question || ''}`.toLowerCase().includes(query));
    });
  }, [data, older, circle, ownPosts, query, revision]);

  async function more() {
    if (!cursor || busy) return;
    const request = generation.current;
    setBusy(true);
    try {
      const next = await api<FeedResponse>(`/api/feed?before=${encodeURIComponent(cursor)}`);
      if (request !== generation.current) return;
      setOlder(previous => ({ revision, posts: [...(previous.revision === revision ? previous.posts : []), ...next.posts] }));
      setCursor(next.nextCursor);
    } catch (error) {
      if (request === generation.current) toast(error instanceof Error ? error.message : 'Could not load more posts.');
    } finally {
      if (request === generation.current) setBusy(false);
    }
  }

  function clearFilter(name: 'circle' | 'q' | 'post' | 'view') {
    setParams(previous => { previous.delete(name); return previous; });
  }

  function chooseFilter(value: string) {
    const selected = filterOptions.find(option => option.value === value);
    if (!selected) return;
    setParams(previous => {
      const next = new URLSearchParams(previous);
      if (selected.circle === null) next.delete('circle');
      else next.set('circle', selected.circle);
      if (selected.own) next.set('view', 'mine');
      else next.delete('view');
      return next;
    });
  }

  const visiblePosts = validHighlight ? posts.filter(post => post.id !== validHighlight.id) : posts;
  return <div className="feed-layout">
    <section className="feed-main" aria-label="Your feed">
      <h1 className="sr-only">Home feed</h1>
      <UnreadChats />
      <div className="feed-mobile-filter"><select aria-label="Filter feed" value={selectedFilter} onChange={event => chooseFilter(event.target.value)}>{filterOptions.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}</select></div>
      {(circle || ownPosts || query) && <div className={`feed-context ${query ? 'has-search' : ''}`}>
        {circle && <div className="feed-circle-context"><strong>{circle}</strong><button onClick={() => clearFilter('circle')} aria-label="Show all circles"><Icon name="close" size={15} /></button></div>}
        {ownPosts && <div className="feed-own-context"><strong>Your posts</strong><button onClick={() => clearFilter('view')} aria-label="Show everyone’s posts"><Icon name="close" size={15} /></button></div>}
        {query && <div className="feed-query-context"><span>Results for “{params.get('q')}”</span><button onClick={() => clearFilter('q')} aria-label="Clear feed search"><Icon name="close" size={15} /></button></div>}
      </div>}
      {validHighlight && <section className="highlighted-post" aria-label="Selected post">
        <div className="selected-post-label"><span>Selected post</span><button className="icon-button" onClick={() => clearFilter('post')} aria-label="Close selected post"><Icon name="close" size={18} /></button></div>
        <PostCard post={validHighlight} />
      </section>}
      <div className="feed-stream">
        {visiblePosts.map(post => <PostCard key={post.id} post={post} />)}
        {!posts.length && !validHighlight && <EmptyState
          title={query ? 'No posts found.' : circle || ownPosts ? 'No posts here yet.' : 'Your people, right here.'}
          description={query ? 'Try another name or word. Search includes the posts loaded in your feed.' : circle ? 'Posts shared by this circle will appear here.' : ownPosts ? 'Use the plus above to share your first post.' : 'Connect with family and friends to see what they share.'}>
          <Button variant="secondary" onClick={() => open('Invite your people.', <InviteForm />)}><Icon name="people" />Invite someone</Button>
        </EmptyState>}
      </div>
      {cursor ? <div className="feed-end"><Button variant="secondary" disabled={busy} onClick={() => void more()}>{busy ? 'Loading posts…' : 'Earlier posts'}<Icon name="arrow" size={16} /></Button></div>
        : posts.length > 0 && <div className="feed-end"><Icon name="check" size={22} /><p>You’re all caught up.</p></div>}
    </section>
    <FeedSidebar />
  </div>;
}
