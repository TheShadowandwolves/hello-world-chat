import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { Post } from '../../lib/types';
import { api } from '../../lib/api';
import { relative } from '../../lib/format';
import { useHwc } from '../../state/HwcContext';
import { Avatar, Button, Icon, Field, ErrorNotice } from '../../components/ui';
import { MediaGallery } from '../../components/MediaGallery';
import { PollView } from '../../components/PollView';
import { PostComposer } from './PostComposer';

export function PostCard({ post }: { post: Post }) {
  const { data, refresh, toast, open, close } = useHwc();
  const navigate = useNavigate();
  const [comments, setComments] = useState(false);
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState(false);
  const audience = post.audience;
  const label = audience.type === 'connections' ? 'Connections'
    : audience.type === 'category' ? audience.category
    : audience.type === 'people' ? `${audience.ids.length} selected people`
    : audience.type === 'group' ? data.groups.find(group => group.id === audience.groupId)?.name || 'Group'
    : 'Only me';
  const media = post.mediaItems?.length ? post.mediaItems : post.media ? [post.media] : [];

  async function like() {
    setPending(true);
    try {
      await api(`/api/posts/${post.id}/like`, {});
      await refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save your reaction.');
    } finally {
      setPending(false);
    }
  }

  async function addComment(event: FormEvent) {
    event.preventDefault();
    if (!comment.trim() || pending) return;
    setPending(true);
    try {
      await api(`/api/posts/${post.id}/comments`, { body: comment });
      setComment('');
      await refresh();
    } catch (error) {
      toast(error instanceof Error ? error.message : 'Could not save your comment.');
    } finally {
      setPending(false);
    }
  }

  function branch() {
    if (post.threadId) {
      navigate(`/chats/${post.threadId}`);
      return;
    }
    open('Start a conversation.', <StartConversation post={post} />);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(`${location.origin}/?post=${encodeURIComponent(post.id)}`);
      toast('Post link copied. Original sharing permissions still apply.');
    } catch {
      toast('Copy the post URL from your browser.');
    }
  }

  function menu() {
    open('About this post.', <div className="form-stack">
      <div className="notice"><Icon name="lock" /><p>Shared with {label}. Comments, attachments and the conversation follow this audience.</p></div>
      {post.canEdit && <Button variant="secondary" onClick={() => open('Edit your post.', <PostComposer post={post} />)}><Icon name="edit" />Edit post</Button>}
      {post.canDelete && <Button variant="danger" onClick={() => open('Remove this post?', <ConfirmDelete post={post} />)}><Icon name="trash" />Delete post</Button>}
      {post.author.id !== data.user.id && <>
        <Button variant="secondary" onClick={() => open('Keep this space kind.', <ReportForm type="post" id={post.id} />)}><Icon name="flag" />Report post</Button>
        <Button variant="secondary" onClick={() => { close(); navigate(`/profile/${post.author.id}`); }}><Icon name="people" />View profile</Button>
      </>}
      <Button variant="ghost" onClick={() => void copyLink()}><Icon name="link" />Copy a private link</Button>
      <p className="muted small">A link never changes who can see the original post.</p>
    </div>);
  }

  return <article className={`post hwc-feed-post ${media.length ? 'post-with-media' : 'post-text-only'}`} id={`post-${post.id}`}>
    <header className="post-header">
      <Link to={`/profile/${post.author.id}`} className="post-person">
        <Avatar person={post.author} />
        <span className="post-identity">
          <strong>{post.author.name}{post.author.id === data.user.id && <span className="post-you"> · you</span>}</strong>
          <span className="post-author-meta"><span>{label}{post.adult ? ' · 18+' : ''}</span><span aria-hidden="true">·</span><time dateTime={post.created} title={new Date(post.created).toLocaleString()}>{relative(post.created)}</time>{post.editedAt && <span>· edited</span>}</span>
        </span>
      </Link>
      <button className="icon-button post-more" onClick={menu} aria-label={`Options for ${post.author.name}’s post`}><Icon name="more" size={24} /></button>
    </header>
    {media.length > 0 ? <MediaGallery media={media} layout="carousel" /> : post.body && <p className="post-body post-text-content">{post.body}</p>}
    {post.poll && <div className="post-poll"><PollView poll={post.poll} /></div>}
    <footer className="post-actions">
      <div className="post-action-left">
        <button className={`post-icon-button ${post.liked ? 'liked' : ''}`} disabled={pending} onClick={() => void like()} aria-pressed={post.liked} aria-label={post.liked ? 'Unlike post' : 'Like post'} title={post.liked ? 'Unlike post' : 'Like post'}><Icon name="heart" size={25} /></button>
        <button className="post-icon-button" onClick={() => setComments(!comments)} aria-expanded={comments} aria-controls={`comments-${post.id}`} aria-label="Comment on post" title="Comments"><Icon name="comment" size={25} /></button>
        <button className="post-icon-button conversation-trigger" onClick={branch} aria-label={post.threadId ? 'Open conversation' : 'Start a conversation'} title={post.threadId ? 'Open conversation' : 'Start a conversation'}><Icon name="thread" size={25} /></button>
      </div>
      <button className="post-icon-button" onClick={() => void copyLink()} aria-label="Copy private post link" title="Copy private link"><Icon name="link" size={23} /></button>
    </footer>
    <div className="post-details">
      {post.likes > 0 && <p className="post-likes">{post.likes.toLocaleString()} {post.likes === 1 ? 'like' : 'likes'}</p>}
      {media.length > 0 && post.body && <p className="post-caption"><Link to={`/profile/${post.author.id}`}>{post.author.name}</Link>{' '}<span className="post-body">{post.body}</span></p>}
      {post.comments.length > 0 && <button className="post-comments-link" onClick={() => setComments(!comments)} aria-expanded={comments} aria-controls={`comments-${post.id}`}>{comments ? 'Hide comments' : `View ${post.comments.length === 1 ? '1 comment' : `all ${post.comments.length} comments`}`}</button>}
    </div>
    {comments && <section className="post-comments" id={`comments-${post.id}`} aria-label="Post comments">
      {post.comments.map(item => <div className="post-comment" key={item.id}>
        <Link to={`/profile/${item.author.id}`} aria-label={`View ${item.author.name}’s profile`}><Avatar person={item.author} size="sm" /></Link>
        <div><Link to={`/profile/${item.author.id}`}><strong>{item.author.name}</strong></Link><p>{item.body}</p></div>
      </div>)}
      <form className="comment-form" onSubmit={event => void addComment(event)}>
        <input aria-label="Write a comment" value={comment} onChange={event => setComment(event.target.value)} maxLength={1000} required placeholder="Add a comment…" />
        <button disabled={pending || !comment.trim()} className="comment-submit">Post</button>
      </form>
    </section>}
  </article>;
}
function StartConversation({ post }: {
    post: Post;
}) { const { refresh, close } = useHwc(), navigate = useNavigate(), [title, setTitle] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false); async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); try {
    const result = await api<{
        id: string;
    }>('/api/threads', { sourceType: 'post', sourceId: post.id, title });
    await refresh();
    close();
    navigate(`/chats/${result.id}`);
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not start conversation.');
}
finally {
    setBusy(false);
} } return <form className="form-stack" onSubmit={e => void submit(e)}><blockquote className="source-preview"><strong>{post.author.name}</strong><p>{post.body || 'Shared media or poll'}</p></blockquote><p>Make a little room to talk. Everyone who can see the original post can join.</p><Field label="Conversation name"><input required maxLength={100} value={title} onChange={e => setTitle(e.target.value)} placeholder="What shall we talk about?"/></Field>{error && <ErrorNotice message={error}/>}<Button disabled={busy}>Start conversation<Icon name="thread"/></Button></form>; }
function ConfirmDelete({ post }: {
    post: Post;
}) { const { refresh, close, toast } = useHwc(), [busy, setBusy] = useState(false), [error, setError] = useState(''); async function remove() { setBusy(true); try {
    await api(`/api/posts/${post.id}/delete`, {});
    await refresh();
    close();
    toast('This moment has been removed.');
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not remove post.');
}
finally {
    setBusy(false);
} } return <div className="form-stack"><p>This removes the post from feeds. Its attachments and linked conversation will no longer be available to other people. The server keeps a deleted record.</p>{error && <ErrorNotice message={error}/>}<div className="form-actions"><Button variant="ghost" onClick={close}>Keep it</Button><Button variant="danger" disabled={busy} onClick={() => void remove()}>Delete post</Button></div></div>; }
export function ReportForm({ type, id }: {
    type: 'post' | 'message';
    id: string;
}) { const { close, toast } = useHwc(), [reason, setReason] = useState('Content should be marked 18+'), [detail, setDetail] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState(''); async function submit(e: FormEvent) { e.preventDefault(); setBusy(true); try {
    const result = await api<{
        notice: string;
    }>('/api/reports', { targetType: type, targetId: id, reason: reason + (detail ? `: ${detail}` : '') });
    close();
    toast(result.notice);
}
catch (e) {
    setError(e instanceof Error ? e.message : 'Could not save report.');
}
finally {
    setBusy(false);
} } return <form className="form-stack" onSubmit={e => void submit(e)}><p className="notice">Reports are stored locally in this development app. There is no staffed moderation or emergency response service.</p><Field label="What’s wrong?"><select value={reason} onChange={e => setReason(e.target.value)}><option>Content should be marked 18+</option><option>Bullying or harassment</option><option>Unsafe or unwanted contact</option><option>Spam or misleading content</option><option>Another concern</option></select></Field><Field label="A little context (optional)"><textarea value={detail} maxLength={700} onChange={e => setDetail(e.target.value)} rows={3}/></Field>{error && <ErrorNotice message={error}/>}<Button disabled={busy}>Save report<Icon name="flag"/></Button></form>; }
