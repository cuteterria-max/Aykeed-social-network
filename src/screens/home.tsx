import { useState, useEffect, useRef } from 'react'
import { Icon } from '../lib/icons'
import { supabase, type Post, type Story, type Profile } from '../lib/supabase'
import { fetchPosts, hydratePosts, timeAgo, uploadToMediaBucket } from '../lib/data'
import { BrandHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, ActionModal, useToast } from '../components/shared'
import { PostCard } from '../components/post-card'

const PAGE_SIZE = 10

export function HomeScreen({ profile: myProfile, myId, unreadCount, navigate, onOpenProfile, onRefreshProfile, onOpenPost }: {
  profile: Profile | null
  myId: string
  unreadCount: number
  navigate: (screen: 'create' | 'notifications') => void
  onOpenProfile: (userId: string) => void
  onOpenPost: (postId: string) => void
  onRefreshProfile: () => Promise<void>
}) {
  const [feed, setFeed] = useState<'worldwide' | 'local'>('worldwide')
  const [radiusKm, setRadiusKm] = useState(25)
  const [posts, setPosts] = useState<Post[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [loadingMore, setLoadingMore] = useState(false)
  const [hasMore, setHasMore] = useState(true)
  const [newPostsAvailable, setNewPostsAvailable] = useState(false)
  const [stories, setStories] = useState<Story[]>([])
  const [addStoryOpen, setAddStoryOpen] = useState(false)
  const [viewingStory, setViewingStory] = useState<Story[] | null>(null)
  const { show, node } = useToast()
  const sentinel = useRef<HTMLDivElement | null>(null)

  const loadStories = async () => {
    const { data } = await supabase
      .from('stories')
      .select('*, profiles!stories_user_id_fkey (id, username, full_name, avatar_url)')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false })
      .limit(30)
    setStories((data as unknown as Story[]) || [])
  }

  const loadPosts = async (scope: 'worldwide' | 'local', before?: string) => {
    const { posts: list, error } = await fetchPosts({
      scope,
      city: myProfile?.city || undefined,
      country: myProfile?.country || undefined,
      limit: PAGE_SIZE,
      before,
    })
    if (error) return { list: [], error }
    const hydrated = await hydratePosts(list, myId)
    return { list: hydrated, error: null }
  }

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError('')
    setHasMore(true)
    loadPosts(feed).then(({ list, error }) => {
      if (cancelled) return
      if (error) setError(error)
      setPosts(list)
      setLoading(false)
      setHasMore(list.length === PAGE_SIZE)
    })
    loadStories()
    return () => { cancelled = true }
  }, [feed])
  useEffect(() => {
const channel = supabase
.channel('home-new-posts')
.on(
'postgres_changes',
{ event: 'INSERT', schema: 'public', table: 'posts' },
() => {
setNewPostsAvailable(true)
}
)
.subscribe()

return () => {
supabase.removeChannel(channel)
}
}, [])
  useEffect(() => {
    const target = sentinel.current
    if (!target) return
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting || loadingMore || !hasMore || loading || posts.length === 0) return
      setLoadingMore(true)
      loadPosts(feed, posts[posts.length - 1].created_at).then(({ list, error }) => {
        if (error) show('Could not load more posts.')
        setPosts((current) => [...current, ...list])
        setHasMore(list.length === PAGE_SIZE)
        setLoadingMore(false)
      })
    }, { rootMargin: '200px' })
    observer.observe(target)
    return () => observer.disconnect()
  }, [posts, loadingMore, hasMore, loading, feed])
const postsRef = useRef<Post[]>([])
postsRef.current = posts

useEffect(() => {
  let timer: number | undefined
  const refresh = () => {
    window.clearTimeout(timer)
    timer = window.setTimeout(async () => {
      const fresh = await hydratePosts(postsRef.current, myId)
      setPosts((list) => list.map((p) => fresh.find((f) => f.id === p.id) || p))
    }, 400)
  }
  const channel = supabase
    .channel('home-counts')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'likes' }, refresh)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, refresh)
    .subscribe()
  return () => {
    window.clearTimeout(timer)
    supabase.removeChannel(channel)
  }
}, [myId])
  const updatePost = (updated: Post) => {
    setPosts((list) => list.map((p) => (p.id === updated.id ? updated : p)))
  }

  const myStory = stories.find((s) => s.user_id === myId)
  const otherStories = stories.filter((s) => s.user_id !== myId)
  const storyOwners: { user: string; avatar: string; stories: Story[] }[] = []
  for (const story of otherStories) {
    const existing = storyOwners.find((o) => o.user === story.user_id)
    if (existing) existing.stories.push(story)
    else storyOwners.push({ user: story.user_id, avatar: story.profiles?.avatar_url || '', stories: [story] })
  }

  return (
    <>
      {node}
      <BrandHeader profile={myProfile} onProfile={() => onOpenProfile(myId)} onNotifications={() => navigate('notifications')} unreadCount={unreadCount} />
      <main className="screen-content home-content">
     {newPostsAvailable && (
<button
onClick={() => {
setLoading(true)
loadPosts(feed).then(({ list, error }) => {
if (error) setError(error)
else {
setPosts(list)
setHasMore(list.length === PAGE_SIZE)
setNewPostsAvailable(false)
}
setLoading(false)
})
}}
style={{
position: 'fixed',
top: 85,
left: '50%',
transform: 'translateX(-50%)',
zIndex: 9999,
padding: '12px 20px',
borderRadius: 25,
background: '#2563eb',
color: 'white',
border: 'none',
cursor: 'pointer',
boxShadow: '0 4px 12px rgba(0,0,0,0.25)',
whiteSpace: 'nowrap'
}}
>
New posts available — Tap to refresh
</button>
)}
        <div className="welcome-row">
          <div><p className="eyebrow">YOUR NETWORK</p><h1>Good {new Date().getHours() < 12 ? 'morning' : new Date().getHours() < 18 ? 'afternoon' : 'evening'}, {myProfile?.full_name?.split(' ')[0] || 'there'}</h1></div>
          {myProfile?.city && <div className="weather-pill">{myProfile.city} <span>{myProfile.country}</span></div>}
        </div>
        <div className="feed-tabs" role="tablist">
          <button role="tab" aria-selected={feed === 'worldwide'} className={feed === 'worldwide' ? 'active' : ''} onClick={() => setFeed('worldwide')}><Icon name="globe" size={18} />Worldwide</button>
          <button role="tab" aria-selected={feed === 'local'} className={feed === 'local' ? 'active' : ''} onClick={() => setFeed('local')}><Icon name="pin" size={18} />Local</button>
        </div>
        {feed === 'local' && (
      <div className="radius-control">
        <label htmlFor="radius-slider">Radius: {radiusKm} km</label>
        <input
          id="radius-slider"
          type="range"
          min={5}
          max={100}
          step={1}
          value={radiusKm}
          onChange={(e) => setRadiusKm(Number(e.target.value))}
        />
      </div>
    )}
        <section className="story-row" aria-label="Stories">
          <button className="story add-story" onClick={() => setAddStoryOpen(true)}>
            <span className={myStory ? 'has-story' : ''}>{myStory ? <Avatar src={myStory.profiles?.avatar_url} name={myProfile?.full_name} size={50} /> : <Icon name="plus" size={20} />}</span>
            <small>Your story</small>
          </button>
          {storyOwners.map((owner) => (
            <button className="story" key={owner.user} onClick={() => setViewingStory(owner.stories)}>
              <span className="story-ring"><Avatar src={owner.avatar} name={owner.stories[0].profiles?.full_name} size={50} /></span>
              <small>{owner.stories[0].profiles?.full_name?.split(' ')[0] || 'Member'}</small>
            </button>
          ))}
        </section>
        <section className="feed-list">
          {loading && <LoadingBlock label="Loading your feed…" />}
          {error && <ErrorBlock message={error} onRetry={() => { setLoading(true); loadPosts(feed).then(({ list, error }) => { if (error) setError(error); else setPosts(list); setLoading(false) }) }} />}
          {!loading && !error && posts.length === 0 && (
            <EmptyBlock
              title={feed === 'local' ? 'No local posts yet' : 'No posts yet'}
              hint={feed === 'local' ? 'Add your city in your profile or switch to Worldwide.' : 'Be the first to share something.'}
            />
          )}
      {!loading && posts.map((post) => (
        <PostCard
          post={post}
          key={post.id}
          myId={myId}
          onOpenProfile={onOpenProfile}
          onUpdate={updatePost}
          onOpenPost={onOpenPost}
        />
      ))}
      {loadingMore && <LoadingBlock label="Loading more…" />}
<div ref={sentinel} style={{ height: 20 }} />
</section>
      </main>
      {addStoryOpen && <AddStoryModal myId={myId} onClose={() => setAddStoryOpen(false)} onDone={() => { setAddStoryOpen(false); loadStories() }} showError={show} />}
      {viewingStory && <StoryViewer stories={viewingStory} onClose={() => setViewingStory(null)} onDelete={(id) => { setStories((list) => list.filter((s) => s.id !== id)); setViewingStory(null) }} isMine={myId} />}
    </>
  )
}

function AddStoryModal({ myId, onClose, onDone, showError }: { myId: string; onClose: () => void; onDone: () => void; showError: (message: string) => void }) {
  const [file, setFile] = useState<File | null>(null)
  const [caption, setCaption] = useState('')
  const [uploading, setUploading] = useState(false)

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!file) return
    setUploading(true)
    const { url, error: uploadError } = await uploadToMediaBucket(myId, file)
    if (uploadError || !url) {
      setUploading(false)
      showError(uploadError || 'Could not upload your story')
      return
    }
    const mediaType = file.type.startsWith('video') ? 'video' : 'image'
    const { error } = await supabase.from('stories').insert({ media_url: url, media_type: mediaType, caption })
    setUploading(false)
    if (error) {
      showError(error.message)
      return
    }
    onDone()
  }

  return (
    <ActionModal title="Add to your story" onClose={onClose}>
      <form className="story-form" onSubmit={submit}>
        <label className="file-label">
          <input type="file" accept="image/*,video/*" hidden onChange={(event) => setFile(event.target.files?.[0] || null)} />
          <Icon name="image" size={22} />
          <span>{file ? file.name : 'Choose a photo or video'}</span>
        </label>
        <input className="story-caption" value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="Add text (optional)" />
        <button className="auth-primary" type="submit" disabled={!file || uploading}>{uploading ? 'Sharing…' : 'Share story'}</button>
      </form>
    </ActionModal>
  )
}

function StoryViewer({ stories, onClose, onDelete, isMine }: { stories: Story[]; onClose: () => void; onDelete: (id: string) => void; isMine: string }) {
  const [index, setIndex] = useState(0)
  const story = stories[index]
  const next = () => (index + 1 < stories.length ? setIndex(index + 1) : onClose())

  return (
    <div className="story-viewer" onClick={onClose}>
      <div className="story-viewer-card" onClick={(event) => event.stopPropagation()}>
        <div className="story-progress">
          {stories.map((_, i) => <span key={i} className={i <= index ? 'done' : ''} />)}
        </div>
        <div className="story-viewer-head">
          <Avatar src={story.profiles?.avatar_url} name={story.profiles?.full_name} size={34} />
          <div><strong>{story.profiles?.full_name}</strong><small>{timeAgo(story.created_at)}</small></div>
          {story.user_id === isMine && (
            <button
              onClick={async () => {
                await supabase.from('stories').delete().eq('id', story.id)
                onDelete(story.id)
              }}
              aria-label="Delete story"
            >
              <Icon name="trash" size={19} />
            </button>
          )}
          <button onClick={onClose} aria-label="Close">✕</button>
        </div>
        {story.media_type === 'video' ? (
          <video src={story.media_url} autoPlay onEnded={next} controls />
        ) : (
          <img src={story.media_url} alt="" />
        )}
        {story.caption && <p className="story-caption">{story.caption}</p>}
        <button className="story-next" onClick={next} aria-label="Next story"><Icon name="chevron" /></button>
      </div>
    </div>
  )
}
