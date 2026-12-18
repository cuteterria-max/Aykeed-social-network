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
    <p onClick={() => onOpenProfile(post.user_id)}>@{post.user_id}</p>
    {post.caption && <p className="post-copy">{post.caption}</p>}
    {post.post_media?.[0]?.url && (
      post.post_media[0].media_type === 'video' ? (
        <video src={post.post_media[0].url} controls playsInline className="post-image" />
      ) : (
        <img src={post.post_media[0].url} alt="" className="post-image" />
      )
    )}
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