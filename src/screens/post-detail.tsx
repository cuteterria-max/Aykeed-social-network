import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { fetchComments } from '../lib/data';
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
  const [newComment, setNewComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [commentError, setCommentError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);

    Promise.all([
      supabase
       .from('posts')
        .select(`
          *,
          profiles!posts_user_id_fkey (
            id,
            username,
            full_name,
            avatar_url,
            city,
            country,
            visibility
          ),
          post_media (
            id,
            post_id,
            url,
            media_type,
            position
          )
        `)
       .eq('id', postId)
        .single(),
      fetchComments(postId),
    ])
      .then(([postRes, commentList]) => {
        if (!active) return;

        if (!postRes.error && postRes.data) {
          setPost(postRes.data as Post);
        }

        setComments(commentList.comments ?? []);
        if (commentList.error) setCommentError(commentList.error);
        setLoading(false);
      })
      .catch(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [postId]);

  const handleComment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!newComment.trim() || submitting) return;

    setSubmitting(true);
   setCommentError('');

    try {
     const { error } = await supabase.from('comments').insert({
        post_id: postId,
        user_id: myId,
        body: newComment.trim(),
        parent_id: null,
      });

      if (error) {
        setCommentError(error.message);
        return;
      }

      setNewComment('');

      const result = await fetchComments(postId);
      setComments(result.comments ?? []);
    } catch {
      setCommentError('Unable to post comment. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return <div className="post-detail-loading">Loading post...</div>;
  }

  if (!post) {
    return <div className="post-detail-loading">Post not found.</div>;
  }

  return (
    <div className="post-detail-page">
      <header className="post-detail-header">
        <button type="button" onClick={onBack} className="post-back-button">
          ← Back
        </button>
        <h2>Post</h2>
      </header>

      <article className="post-detail-card">
        <div className="post-author">
          <img
            src={post.profiles?.avatar_url || '/default-avatar.png'}
            alt="Profile"
            className="post-avatar"
          />

          <div className="post-author-info">
            <button
              type="button"
              className="post-author-name"
              onClick={() => onOpenProfile(post.user_id)}
            >
          {post.profiles?.full_name || post.profiles?.username || 'User'}
            </button>

            <span>
              @{post.profiles?.username || 'user'}
            </span>
          </div>
        </div>

        {post.caption && (
          <p className="post-copy">{post.caption}</p>
        )}

        {post.post_media?.map((media) => (
          <div key={media.id} className="post-detail-media">
            {media.media_type === 'video' ? (
              <video
                src={media.url}
                controls
                playsInline
                className="post-image"
              />
            ) : (
              <img
                src={media.url}
                alt="Post media"
                className="post-image"
              />
            )}
          </div>
        ))}
      </article>

      <section className="post-detail-comments" id="comments">
        <h3>Comments ({comments.length})</h3>

        <form onSubmit={handleComment} className="comment-form">
          <textarea
            value={newComment}
            onChange={(e) => setNewComment(e.target.value)}
            placeholder="Write a comment..."
            className="comment-textarea"
            rows={3}
          />

          {commentError && (
            <p className="comment-error">{commentError}</p>
          )}

          <div className="comment-form-actions">
            <button
              type="button"
              className="comment-cancel-button"
              onClick={() => {
                setNewComment('');
                setCommentError('');
              }}
            >
              Cancel
            </button>

            <button
              type="submit"
              className="comment-submit-button"
              disabled={submitting || !newComment.trim()}
            >
              {submitting ? 'Posting...' : 'Post Comment'}
            </button>
          </div>
        </form>

        <div className="comments-list">
          {comments.length === 0 ? (
            <p className="no-comments">
              No comments yet. Be the first to comment!
            </p>
          ) : (
            comments.map((c) => (
              <div key={c.id} className="comment-item">
                <strong>
                 {c.profiles?.full_name || c.profiles?.username || 'User'}

                </strong>

                <p>{c.body}</p>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  );
}