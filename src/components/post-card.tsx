import { useState, useEffect, useRef } from 'react'
import type { IconName } from '../lib/icons'
import { Icon } from '../lib/icons'
import type { Post, Comment, Profile } from '../lib/supabase'
import { supabase } from '../lib/supabase'
import { toggleLike, timeAgo, fetchComments } from '../lib/data'
import { Avatar, ErrorBlock, EmptyBlock, LoadingBlock, useToast, ActionModal } from './shared'

export function PostCard({ post, myId, onOpenProfile, onUpdate, onOpenPost }: {
  post: Post
  myId: string
  onOpenProfile: (userId: string) => void
  onUpdate: (post: Post) => void
  onOpenPost?: (postId: string, focusComments?: boolean) => void
}) {
  const [liked, setLiked] = useState(post.liked_by_me)
  const [likeCount, setLikeCount] = useState(post.like_count)
  const [busy, setBusy] = useState(false)
  const [showCommentInput, setShowCommentInput] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const [hidden, setHidden] = useState(false)
  const [deleted, setDeleted] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [editText, setEditText] = useState(post.caption)
  const [savingEdit, setSavingEdit] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reportReason, setReportReason] = useState('')
  const [reporting, setReporting] = useState(false)
  const [saved, setSaved] = useState<boolean | null>(null)
  const { show, node } = useToast()
  const author = post.profiles
  const [fullMedia, setFullMedia] = useState<{ url: string; type: 'image' | 'video' } | null>(null)
  const isMine = post.user_id === myId
const videoRef = useRef<HTMLVideoElement | null>(null);

useEffect(() => {
  const video = videoRef.current;
  if (!video) return;

  const observer = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) {
        video.pause();
      }
    },
    { threshold: 0.25 }
  );

  observer.observe(video);
  return () => observer.disconnect();
}, []);
  useEffect(() => {
    let cancelled = false
    supabase
      .from('saved_posts')
      .select('post_id')
      .eq('user_id', myId)
      .eq('post_id', post.id)
      .maybeSingle()
      .then(({ data }) => { if (!cancelled) setSaved(Boolean(data)) })
    return () => { cancelled = true }
  }, [myId, post.id])
useEffect(() => {
  setLiked(post.liked_by_me)
  setLikeCount(post.like_count)
}, [post.liked_by_me, post.like_count])
  const toggleSave = async () => {
    if (saved === null) return
    if (saved) {
      const { error } = await supabase.from('saved_posts').delete().eq('user_id', myId).eq('post_id', post.id)
      if (error) { show('Could not unsave the post. Try again.'); return }
      setSaved(false)
      show('Removed from saved.', 'success')
    } else {
      const { error } = await supabase.from('saved_posts').insert({ post_id: post.id })
      if (error) { show('Could not save the post. Try again.'); return }
      setSaved(true)
      show('Post saved.', 'success')
    }
  }

  const copyLink = async () => {
    const url = `${window.location.origin}/?post=${post.id}`
    try {
      await navigator.clipboard.writeText(url)
      show('Link copied.', 'success')
    } catch {
      show('Could not copy the link on this device.')
    }
  }

  if (hidden || deleted) return null

  const onLike = async () => {
    if (busy) return
    setBusy(true)
    const nextLiked = !liked
    setLiked(nextLiked)
    setLikeCount((count) => count + (nextLiked ? 1 : -1))
    const { error } = await toggleLike(post.id, liked)
    if (error) {
      setLiked(!nextLiked)
      setLikeCount((count) => count + (nextLiked ? -1 : 1))
      show('Could not save your like. Try again.')
    } else {
      onUpdate({ ...post, liked_by_me: nextLiked, like_count: likeCount + (nextLiked ? 1 : -1) })
    }
    setBusy(false)
  }

  return (
   <article
  className="post-card"
  style={{ cursor: 'pointer' }}
  onClick={() => onOpenPost?.(post.id)}
>
      {node}
      <div className="post-meta">
<button
  onClick={(e) => {
    e.stopPropagation();
    onOpenProfile(post.user_id);
  }}
  aria-label={"Open " + (author?.username || "profile")}
>
  <Avatar src={author?.avatar_url} name={author?.full_name} size={44} />
</button>
        <div className="post-author">
          <strong>{author?.full_name || 'Member'}</strong>
         <span>{timeAgo(post.created_at)} · {post.audience === 'local' ? 'Local' : post.audience === 'both' ? 'Local & Worldwide' : 'Worldwide'}</span>
        </div>
       <div style={{ position: 'relative' }}> 
        {menuOpen && (
          <>
          <div className="menu-backdrop" onClick={(e) => { e.stopPropagation(); setMenuOpen(false) }} />
            <div className="post-menu">
              {isMine && (
                <>
                 <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); setEditOpen(true) }}><Icon name="edit" size={16} />Edit post</button>
                 <button className="danger" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); setConfirmDelete(true) }}><Icon name="trash" size={16} /> Delete post</button>
                </>
              )}
              <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); toggleSave() }}><Icon name="bookmark" size={16} /> {saved ? 'Unsave post' : 'Save post'}</button>
             <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); copyLink() }}><Icon name="send" size={16} /> Copy post link</button>
              {!isMine && (
                <>
                 <button onClick={(e) => { e.stopPropagation(); setMenuOpen(false); setHidden(true) }}><Icon name="eye" size={16} /> Hide post</button>
                 <button className="danger" onClick={(e) => { e.stopPropagation(); setMenuOpen(false); setReportOpen(true) }}><Icon name="flag" size={16} /> Report post</button>
                </>
              )}
            </div>
          </>
        )}
        </div> 
       <button className="more-button" aria-label="More options" onClick={(e) => { e.stopPropagation(); setMenuOpen((o) => !o) }}><Icon name="more" size={18} /></button>
      </div>
  {post.share_location && post.city && (
  <div className="location-chip">
    <Icon name="pin" size={13} />
    {post.city}
  {post.country ? `, ${post.country}` : ""}
  </div>
)}
      {post.caption && <p className="post-copy">{post.caption}</p>}
     {Boolean(post.post_media?.[0]?.url) && (
  post.post_media[0].media_type === 'video' ? (
    <div>
   <video
  ref={videoRef}
  className="post-image"
  src={post.post_media[0].url}
  controls
  style={{ cursor: 'pointer' }}
  onClick={(e) => {
    e.stopPropagation();
    setFullMedia({ url: post.post_media[0].url, type: 'video' });
  }}
/>
      <button
        type="button"
       onClick={(e) => { e.stopPropagation(); setFullMedia({ url: post.post_media[0].url, type: 'video' }) }}
        style={{
          marginTop: '6px',
          fontSize: '12px',
          cursor: 'pointer',
          background: 'transparent',
          border: 'none',
          color: 'inherit',
          textDecoration: 'underline',
        }}
      >
        Expand video
      </button>
    </div>
  ) : (
    <img
      className="post-image"
      src={post.post_media[0].url}
      alt={post.caption || 'Post image'}
      onClick={(e) => { e.stopPropagation(); setFullMedia({ url: post.post_media[0].url, type: 'image' }) }}
      style={{ cursor: 'zoom-in' }}
    />
  )
)}
      <div className="post-actions">
      <button className={liked ? 'liked' : ''} onClick={(e) => { e.stopPropagation(); onLike() }}><Icon name="heart" size={21} filled={liked} />{likeCount}</button>
<button
  onClick={(e) => {
    e.stopPropagation()
    setShowCommentInput(prev => !prev)
  }}
>
 <Icon name="comment" size={21} />
  {post.comment_count ?? 0}
</button>
<ShareButton post={post} />
      </div>
     {showCommentInput && (
  <QuickCommentForm
    postId={post.id}
    onClose={() => setShowCommentInput(false)}
    onSuccess={() => {
      onUpdate({
        ...post,
        comment_count: (post.comment_count ?? 0) + 1
      })
      setShowCommentInput(false)
    }}
  />
)}
      {editOpen && (
        <ActionModal title="Edit post" onClose={() => setEditOpen(false)}>
          <form
            className="story-form"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!editText.trim()) return
              setSavingEdit(true)
              const { error } = await supabase.from('posts').update({ caption: editText.trim() }).eq('id', post.id)
              setSavingEdit(false)
              if (error) { show('Could not update the post. Try again.'); return }
              onUpdate({ ...post, caption: editText.trim() })
              setEditOpen(false)
              show('Post updated.', 'success')
            }}
          >
            <textarea
              className="story-caption"
              value={editText}
              onChange={(event) => setEditText(event.target.value)}
              placeholder="Update your post…"
              autoFocus
            />
            <button className="publish-button" type="submit" disabled={savingEdit || !editText.trim()}>
              {savingEdit ? 'Saving…' : 'Save changes'}
            </button>
          </form>
        </ActionModal>
      )}
      {confirmDelete && (
        <ActionModal title="Delete post?" onClose={() => setConfirmDelete(false)}>
          <p className="modal-note">This permanently removes the post, its media and its comments. This cannot be undone.</p>
          <div className="modal-actions">
            <button className="settings-save ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button
              className="settings-save danger"
              disabled={deleting}
              onClick={async () => {
                setDeleting(true)
                const { error } = await supabase.from('posts').delete().eq('id', post.id)
                setDeleting(false)
                if (error) { show('Could not delete the post. Try again.'); return }
                setConfirmDelete(false)
                setDeleted(true)
                show('Post deleted.', 'success')
              }}
            >{deleting ? 'Deleting…' : 'Delete'}</button>
          </div>
        </ActionModal>
      )}
      {reportOpen && (
        <ActionModal title="Report post" onClose={() => setReportOpen(false)}>
          <form
            className="story-form"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!reportReason) return
              setReporting(true)
              const { error } = await supabase.from('reports').insert({
                reporter_id: myId,
                reported_id: post.user_id,
                reason: `post: ${reportReason}`,
              })
              setReporting(false)
              if (error) { show('Could not send the report. Try again.'); return }
              setReportOpen(false)
              show('Report sent. Thank you.', 'success')
            }}
          >
            <p className="modal-note">Why are you reporting this post?</p>
            {['Spam or scam', 'Harassment or hate', 'Misinformation', 'Inappropriate content', 'Something else'].map((reason) => (
              <label className="check-row report-option" key={reason}>
                <input
                  type="radio"
                  name="report-reason"
                  checked={reportReason === reason}
                  onChange={() => setReportReason(reason)}
                />
                <span>{reason}</span>
              </label>
            ))}
            <button className="publish-button" type="submit" disabled={reporting || !reportReason}>
              {reporting ? 'Sending…' : 'Send report'}
            </button>
          </form>
      </ActionModal>
  )}
  {fullMedia && (

    <div
      onClick={(e) => { e.stopPropagation(); setFullMedia(null) }}
      style={{
        position: 'fixed',
        inset: 0,
        backgroundColor: 'rgba(0, 0, 0, 0.92)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 9999,
        padding: '16px',
      }}
    >
      <button
        type="button"
        aria-label="Close full view"
        onClick={(e) => { e.stopPropagation(); setFullMedia(null) }}
        style={{
          position: 'fixed',
          top: '16px',
          right: '16px',
          width: '36px',
          height: '36px',
          borderRadius: '9999px',
          border: 'none',
          backgroundColor: 'rgba(255, 255, 255, 0.16)',
          color: '#fff',
          fontSize: '20px',
          lineHeight: 1,
          cursor: 'pointer',
          zIndex: 10000,
        }}
      >
        ×
      </button>

      {fullMedia.type === 'video' ? (
        <video
          src={fullMedia.url || undefined}
          controls
          autoPlay
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: '100%',
            maxHeight: '90vh',
            borderRadius: '6px',
          }}
        />
      ) : (
        <img
          src={fullMedia.url || undefined}
          alt="Full view"
          onClick={(e) => e.stopPropagation()}
          style={{
            maxWidth: '100%',
            maxHeight: '90vh',
            objectFit: 'contain',
            borderRadius: '6px',
          }}
        />
      )}
    </div>
  )}

    </article>
  )
}

function ShareButton({ post }: { post: Post }) {
  const [shared, setShared] = useState(false)
  const share = async () => {
    const url = `${window.location.origin}/?post=${post.id}`
    try {
      if (navigator.share) {
        await navigator.share({ title: 'NEIGBOR', text: post.caption, url })
        return
      }
      await navigator.clipboard.writeText(url)
      setShared(true)
      window.setTimeout(() => setShared(false), 2000)
    } catch {
      // user dismissed the share sheet or clipboard is unavailable
    }
  }
  return (
    <button onClick={share}><Icon name="send" size={21} /><span>{shared ? 'Copied' : 'Share'}</span></button>
  )
}
function QuickCommentForm({
  postId,
  onClose,
  onSuccess,
}: {
  postId: string
  onClose: () => void
  onSuccess: () => void
}) {
  const [draft, setDraft] = useState('')
  const [submitting, setSubmitting] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft.trim() || submitting) return

    setSubmitting(true)

    const { data, error } = await supabaseInsertComment(
      postId,
      draft.trim(),
      null
    )

    setSubmitting(false)

    if (error || !data) return

    setDraft('')
    onSuccess()
  }

  return (
    <form
      className="comment-form"
      onClick={(e) => e.stopPropagation()}
      onSubmit={submit}
    >
      <input
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        placeholder="Add a comment..."
      />

      <button type="submit" disabled={submitting || !draft.trim()}>
        <Icon name="send" size={17} />
      </button>

      <button type="button" onClick={onClose}>
        Cancel
      </button>
    </form>
  )
}
function CommentsPanel({ postId, myId, onCountChange }: { postId: string; myId: string; onCountChange: (count: number) => void }) {
  const [comments, setComments] = useState<Comment[] | null>(null)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState('')
  const [replyTo, setReplyTo] = useState<Comment | null>(null)
  const [submitting, setSubmitting] = useState(false)

  const load = async () => {
    const { comments: list, error } = await fetchComments(postId)
    if (error) {
      setError(error)
    } else {
      setComments(list)
      onCountChange(list.length)
    }
  }

  if (comments === null && !error) {
    load().catch(() => setError('Could not load comments'))
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft.trim()) return
    setSubmitting(true)
    const { data, error } = await supabaseInsertComment(postId, draft.trim(), replyTo?.id || null)
    setSubmitting(false)
    if (error || !data) {
      setError(error || 'Could not post your comment')
      return
    }
    setComments((list) => [...(list || []), data])
    onCountChange((comments?.length || 0) + 1)
    setDraft('')
    setReplyTo(null)
  }

  const removeComment = async (comment: Comment) => {
    const { error } = await supabase.from('comments').delete().eq('id', comment.id)
    if (error) {
      setError(error.message)
      return
    }
    setComments((list) => (list || []).filter((c) => c.id !== comment.id))
    onCountChange(Math.max(0, (comments?.length || 1) - 1))
  }

  return (
    <div className="comments-panel">
      {error && <ErrorBlock message={error} onRetry={() => { setError(''); load() }} />}
      {!error && comments === null && <LoadingBlock label="Loading comments…" />}
      {!error && comments !== null && comments.length === 0 && <EmptyBlock title="No comments yet" hint="Be the first to say something." />}
      {comments?.map((comment) => (
        <div className="comment-row" key={comment.id}>
          <Avatar src={comment.profiles?.avatar_url} name={comment.profiles?.full_name} size={30} />
          <div className="comment-body">
            <p><strong>{comment.profiles?.full_name || 'Member'}</strong> {comment.body}</p>
            <div className="comment-meta">
              <span>{timeAgo(comment.created_at)}</span>
              <button onClick={() => setReplyTo(comment)}>Reply</button>
              {comment.user_id === myId && <button onClick={() => removeComment(comment)}>Delete</button>}
            </div>
          </div>
        </div>
      ))}
      {replyTo && <div className="replying-to">Replying to {replyTo.profiles?.full_name} <button onClick={() => setReplyTo(null)}>Cancel</button></div>}
      <form className="comment-form" onSubmit={submit}>
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Add a comment…" />
        <button type="submit" disabled={submitting || !draft.trim()}><Icon name="send" size={17} /></button>
      </form>
    </div>
  )
}

async function supabaseInsertComment(postId: string, body: string, parentId: string | null): Promise<{ data: Comment | null; error: string | null }> {
  const { data, error } = await supabase
    .from('comments')
    .insert({ post_id: postId, body, parent_id: parentId })
    .select('*, profiles!comments_user_id_fkey (id, username, full_name, avatar_url)')
    .single()
  if (error) return { data: null, error: error.message }
  return { data: data as unknown as Comment, error: null }
}
