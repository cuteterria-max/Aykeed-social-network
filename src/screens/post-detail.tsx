import { useEffect, useState, useCallback } from 'react';
import { supabase } from '../lib/supabase';
import { fetchComments, toggleLike, timeAgo, formatTime, hydratePosts } from '../lib/data';
import { Icon } from '../lib/icons';
import { Avatar, LoadingBlock, useToast } from '../components/shared';
import type { Post, Comment } from '../lib/supabase';

export function PostDetailScreen({
  postId,
  myId,
  onBack,
  onOpenProfile,
}: {
  postId: string;
  myId: string;
  onBack: () => void;
  onOpenProfile: (userId: string) => void;
}) {
  const [post, setPost] = useState<Post | null>(null);
  const [comments, setComments] = useState<Comment[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');
  const [liked, setLiked] = useState(post?.liked_by_me ?? false);
  const [likeCount, setLikeCount] = useState(post?.like_count ?? 0);
  const [likeBusy, setLikeBusy] = useState(false);
  const [copied, setCopied] = useState(false);
    const [showReply, setShowReply] = useState(false);
  const { show, node } = useToast();

  const loadComments = useCallback(async (id: string) => {
    const result = await fetchComments(id);
    setComments(result.comments ?? []);
    if (result.error) setCommentError(result.error);
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError('');

    ;(async () => {
      try {
        const { data, error } = await supabase
          .from('posts')
          .select(`
            *,
            profiles!posts_user_id_fkey (
              id, username, full_name, avatar_url, city, country, visibility
            ),
            post_media ( id, post_id, url, media_type, position )
          `)
          .eq('id', postId)
          .maybeSingle();

        if (!active) return;
        if (error || !data) {
          setLoadError(error?.message || 'This post is no longer available.');
          setLoading(false);
          return;
        }
       const loaded = data as unknown as Post;
const [hydratedPost] = await hydratePosts([loaded], myId);

if (!active) return;

setPost(hydratedPost);
setLiked(hydratedPost.liked_by_me);
setLikeCount(hydratedPost.like_count);
        await loadComments(postId);
        if (active) setLoading(false);
      } catch {
        if (active) {
          setLoadError('Could not load this post. Please try again.');
          setLoading(false);
        }
      }
    })();

    return () => { active = false; };
  }, [postId, loadComments]);
useEffect(() => {
  const refresh = async () => {
    loadComments(postId);
    const [fresh] = await hydratePosts([{ id: postId } as Post], myId);
    setLiked(fresh.liked_by_me);
    setLikeCount(fresh.like_count);
  };
  const channel = supabase
    .channel(`post-live-${postId}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'likes' }, refresh)
    .subscribe();
  return () => { supabase.removeChannel(channel); };
}, [postId, myId, loadComments]);
  const handleLike = async () => {
  if (likeBusy) return;

  const previousLiked = liked;
  const previousCount = likeCount;
  const nextLiked = !previousLiked;
  const nextCount = Math.max(
    0,
    previousCount + (nextLiked ? 1 : -1)
  );

  setLikeBusy(true);
  setLiked(nextLiked);
  setLikeCount(nextCount);

  try {
    const { error } = await toggleLike(postId, previousLiked);

    if (error) {
      setLiked(previousLiked);
      setLikeCount(previousCount);
     show(error?.message ?? 'Unknown like error');
      return;
    }

    setPost((p) =>
      p
        ? {
            ...p,
            liked_by_me: nextLiked,
            like_count: nextCount,
          }
        : p
    );
 } catch (error) {
    setLiked(previousLiked);
    setLikeCount(previousCount);
    show(error?.message ?? 'Unknown like error');
  } finally {
    setLikeBusy(false);
  }
};

  const handleShare = async () => {
    const url = `${window.location.origin}/?post=${postId}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      show('Link copied.', 'success');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      show('Could not copy the link on this device.');
    }
  };

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();
    const body = newComment.trim();
    if (!body || submitting) return;

    setSubmitting(true);
    setCommentError('');

    const { error } = await supabase.from('comments').insert({
      post_id: postId,
      user_id: myId,
      body,
      parent_id: null,
    });

    if (error) {
      setCommentError(error.message.includes('row-level security')
        ? 'You cannot comment on this post right now.'
        : 'Could not post your comment. Please try again.');
      setSubmitting(false);
      return;
    }

    setNewComment('');
    await loadComments(postId);
    setSubmitting(false);
    setShowReply(false);
  };

  if (loading) {
    return <div className="app-canvas"><div className="phone-shell"><LoadingBlock label="Loading post…" /></div></div>;
  }

  if (!post) {
    return (
      <div className="app-canvas"><div className="phone-shell">
        <div className="post-detail-page">
          <header className="post-detail-header">
            <button type="button" onClick={onBack} className="post-back-button" aria-label="Back">
              <Icon name="back" size={18} />
            </button>
            <h2>Post</h2>
          </header>
          <div className="post-detail-missing">{loadError || 'Post not found.'}</div>
        </div>
      </div></div>
    );
  }

  const author = post.profiles;

  return (
    <div className="app-canvas"><div className="phone-shell">
      {node}
      <div className="post-detail-page">
        <header className="post-detail-header">
          <button type="button" onClick={onBack} className="post-back-button" aria-label="Back">
            <Icon name="back" size={18} />
          </button>
          <h2>Post</h2>
        </header>

        <article className="post-detail-card">
          <div className="post-detail-author">
            <button type="button" className="pd-author-trigger" onClick={() => onOpenProfile(post.user_id)} aria-label="Open profile">
              <Avatar src={author?.avatar_url} name={author?.full_name || author?.username} size={44} />
            </button>
            <div className="pd-author-names">
              <button type="button" className="pd-author-name" onClick={() => onOpenProfile(post.user_id)}>
                {author?.full_name || author?.username || 'Member'}
              </button>
              <span className="pd-author-username">@{author?.username || 'user'}</span>
            </div>
          </div>

          {post.caption && <p className="pd-caption">{post.caption}</p>}

          {post.share_location && post.city && (
            <div className="location-chip">
              <Icon name="pin" size={13} />
              {post.city}{post.country ? `, ${post.country}` : ''}
            </div>
          )}

          {post.post_media?.map((media) => (
            <div key={media.id} className="pd-media">
              {media.media_type === 'video' ? (
                <video src={media.url} controls playsInline className="pd-media-item" />
              ) : (
                <img src={media.url} alt="Post media" className="pd-media-item" />
              )}
            </div>
          ))}

          <div className="pd-timestamp" title={post.created_at}>
            <Icon name="clock" size={13} />
            {formatTime(post.created_at)} · {timeAgo(post.created_at)}
          </div>

          <div className="pd-actions">
            <button
              type="button"
              className={`pd-action ${liked ? 'is-liked' : ''}`}
              onClick={handleLike}
              disabled={likeBusy}
              aria-pressed={liked}
              aria-label={liked ? 'Unlike' : 'Like'}
            >
              <Icon name="heart" size={18} filled={liked} />
              <span>{likeCount}</span>
            </button>

                       <button type="button" className="pd-action" onClick={() => setShowReply((open) => !open)} aria-label="Reply" aria-expanded={showReply}>
              <Icon name="comment" size={18} />
              <span>{comments.length}</span>
            </button>

            <button type="button" className={`pd-action ${copied ? 'is-copied' : ''}`} onClick={handleShare} aria-label="Copy link">
              <Icon name="send" size={18} />
              <span>{copied ? 'Copied' : 'Share'}</span>
            </button>
          </div>
        </article>

        <section className="pd-replies" id="comments">
          <h3>Replies ({comments.length})</h3>

                    {showReply && <form onSubmit={handleComment} className="pd-composer">
            <Avatar
              src={author?.avatar_url && post.user_id === myId ? author.avatar_url : undefined}
              name={post.user_id === myId ? author?.full_name : undefined}
              size={36}
            />
            <div className="pd-composer-body">
              <textarea
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                placeholder="Post your reply..."
                className="pd-composer-input"
                rows={2}
                maxLength={1000}
              />
              {commentError && <p className="pd-composer-error">{commentError}</p>}
              <div className="pd-composer-actions">
                <button
                  type="button"
                  className="pd-cancel"
                  onClick={() => { setNewComment(''); setCommentError(''); setShowReply(false); }}
                  disabled={submitting}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="pd-reply-btn"
                  disabled={submitting || !newComment.trim()}
                >
                  <Icon name="send" size={14} />
                  {submitting ? 'Replying…' : 'Reply'}
                </button>
              </div>
            </div>
                   </form>}

          <div className="pd-reply-list">
            {comments.length === 0 && !commentError ? (
              <p className="pd-no-replies">No replies yet. Be the first to reply.</p>
            ) : (
              comments.map((c) => (
                <div key={c.id} className="pd-reply">
                  <button type="button" className="pd-reply-avatar" onClick={() => onOpenProfile(c.user_id)} aria-label="Open profile">
                    <Avatar src={c.profiles?.avatar_url} name={c.profiles?.full_name || c.profiles?.username} size={36} />
                  </button>
                  <div className="pd-reply-body">
                    <div className="pd-reply-head">
                      <button type="button" className="pd-reply-name" onClick={() => onOpenProfile(c.user_id)}>
                        {c.profiles?.full_name || c.profiles?.username || 'Member'}
                      </button>
                      <span className="pd-reply-username">@{c.profiles?.username || 'user'}</span>
                      <span className="pd-reply-dot">·</span>
                      <span className="pd-reply-time">{timeAgo(c.created_at)}</span>
                    </div>
                    <p className="pd-reply-text">{c.body}</p>
                  </div>
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div></div>
  );
}
