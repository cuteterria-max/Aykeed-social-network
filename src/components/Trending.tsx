import { useEffect, useState } from 'react'
import { supabase, type Post } from '../lib/supabase'
import { hydratePosts, timeAgo } from '../lib/data'
import { LoadingBlock, ErrorBlock, EmptyBlock } from './shared'

export function Trending({ myId, onOpenPost }: { myId: string; onOpenPost: (postId: string) => void }) {
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [failed, setFailed] = useState(false)

  const load = async () => {
    try {
      const ranked = await supabase.rpc('get_trending_posts')
      if (ranked.error) throw ranked.error
      const ids = ((ranked.data || []) as { post_id: string }[]).map((row) => row.post_id)
      let list: Post[] = []
      if (ids.length > 0) {
        const res = await supabase
          .from('posts')
          .select('*, profiles!posts_user_id_fkey (id, username, full_name, avatar_url, city, country, visibility), post_media (id, post_id, url, media_type, position)')
          .in('id', ids)
        if (res.error) throw res.error
        const found = (res.data as unknown as Post[]) || []
        found.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id))
        list = await hydratePosts(found, myId)
      }
      setPosts(list)
      setFailed(false)
    } catch (error) {
      console.error('Trending failed', error)
      setFailed(true)
    }
  }

  useEffect(() => {
    load()
    const timer = window.setInterval(load, 5 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [myId])

  return (
    <section className="section-block">
      <div className="section-title"><div><p className="eyebrow">HAPPENING NOW</p><h2>Trending worldwide</h2></div></div>
      {failed && <ErrorBlock message="Could not load trending." onRetry={load} />}
      {!failed && posts === null && <LoadingBlock label="Loading trending…" />}
      {!failed && posts?.length === 0 && <EmptyBlock title="Nothing trending yet" hint="Posts that people like and comment on will show here." />}
      {!failed && posts?.map((post, index) => {
        const image = [...(post.post_media || [])].sort((a, b) => a.position - b.position).find((m) => m.media_type === 'image')
        return (
          <button key={post.id} onClick={() => onOpenPost(post.id)} style={{ display: 'flex', width: '100%', gap: 12, alignItems: 'center', padding: '12px 0', textAlign: 'left' }}>
            <strong style={{ width: 20, fontSize: 18 }}>{index + 1}</strong>
            <span style={{ flex: 1, minWidth: 0 }}>
              <small style={{ display: 'block', opacity: 0.65 }}>{post.profiles?.full_name || 'Member'} · {timeAgo(post.created_at)}</small>
              <strong style={{ display: 'block', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{post.caption || 'Shared a post'}</strong>
              <small style={{ display: 'block', opacity: 0.65 }}>{post.like_count} likes · {post.comment_count} comments</small>
            </span>
            {image && <img src={image.url} alt="" style={{ width: 56, height: 56, borderRadius: 10, objectFit: 'cover' }} />}
          </button>
        )
      })}
    </section>
  )
}