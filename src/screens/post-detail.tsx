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
  .from(‘posts’)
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
  .eq(‘id’, postId)
  .single(),
  fetchComments(postId),
]).then(([postRes, commentList]) => {
  if (!active) return;
  if (!postRes.error && postRes.data) {
    setPost(postRes.data as Post);
  }
  setComments(commentList.comments ?? []);
  setLoading(false);
});

return () => {
  active = false;
};
}, [postId]);

if (loading) return <div>Loading post...</div>;
if (!post) return <div>Post not found.</div>;

return (
<div className="post-detail-page">
<div>
<button type="button" onClick={onBack}>Back</button>
<span>Post</span>
</div>

<article>
  <div className="post-author">
    <img
      src={post.profiles?.avatar_url || '/default-avatar.png'}
      alt="Profile"
      className="post-avatar"
    />

    <div>
      <p
        onClick={() => onOpenProfile(post.user_id)}
        style={{ cursor: 'pointer' }}
      >
        {post.profiles?.full_name  post.profiles?.username  'User'}
      </p>

      <span>
        @{post.profiles?.username || 'user'}
      </span>
    </div>
  </div>

  {post.caption && (
    <p className="post-copy">{post.caption}</p>
  )}

  {post.post_media?.map((media) => (
    <div key={media.id}>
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

  <section id="comments">
    <h3>Comments ({comments.length})</h3>
    {comments.length === 0 ? (
      <p>No comments yet.</p>
    ) : (
      comments.map((c) => (
        <div key={c.id}>
          <strong>@{c.user_id}</strong>
          <p>{c.body ?? c.content ?? ''}</p>
        </div>
      ))
    )}
  </section>
</div>
);
}