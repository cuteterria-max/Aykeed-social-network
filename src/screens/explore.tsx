import { useEffect, useState } from 'react'
import { Icon, type IconName } from '../lib/icons'
import { supabase, type Profile, type Post, type Community } from '../lib/supabase'
import { hydratePosts, timeAgo } from '../lib/data'
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, useToast } from '../components/shared'
import { PostCard } from '../components/post-card'

type SearchTab = 'people' | 'posts' | 'communities'

export function ExploreScreen({ myId, myProfile, onOpenProfile, onOpenCommunity, onOpenDating, onOpenPost }: {
  myId: string
  myProfile: Profile | null
  onOpenProfile: (userId: string) => void
  onOpenCommunity: (community: Community) => void
  onOpenDating: () => void
onOpenPost: (postId: string) => void
}) {
  const [query, setQuery] = useState('')
  const [tab, setTab] = useState<SearchTab>('people')
  const [people, setPeople] = useState<Profile[] | null>(null)
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [communities, setCommunities] = useState<Community[] | null>(null)
  const [nearby, setNearby] = useState<Profile[] | null>(null)
  const [error, setError] = useState('')
  const { show, node } = useToast()

  const search = async () => {
    const term = query.trim()
    if (!term) {
      setPeople(null)
      setPosts(null)
      setCommunities(null)
      return
    }
    setError('')
    const [peopleRes, postsRes, communitiesRes] = await Promise.all([
      supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url, city, country, bio, visibility')
        .or(`username.ilike.%${term}%,full_name.ilike.%${term}%`)
        .neq('id', myId)
        .limit(20),
      supabase
        .from('posts')
        .select('*, profiles!posts_user_id_fkey (id, username, full_name, avatar_url, city, country, visibility), post_media (id, post_id, url, media_type, position)')
        .eq('is_deleted', false)
        .ilike('caption', `%${term}%`)
        .order('created_at', { ascending: false })
        .limit(20),
      supabase
        .from('communities')
        .select('*')
        .ilike('name', `%${term}%`)
        .limit(20),
    ])
    if (peopleRes.error || postsRes.error || communitiesRes.error) {
      setError(peopleRes.error?.message || postsRes.error?.message || communitiesRes.error?.message || 'Search failed')
      setPeople([]); setPosts([]); setCommunities([])
      return
    }
    setPeople((peopleRes.data as unknown as Profile[]) || [])
    const hydrated = await hydratePosts((postsRes.data as unknown as Post[]) || [], myId)
    setPosts(hydrated)
    setCommunities(communitiesRes.data || [])
  }

  useEffect(() => {
    const timer = window.setTimeout(search, 300)
    return () => window.clearTimeout(timer)
  }, [query])

  useEffect(() => {
    if (!myProfile?.city) {
      setNearby(null)
      return
    }
    supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url, city, country, bio, visibility')
      .eq('city', myProfile.city)
      .eq('visibility', 'public')
      .neq('id', myId)
      .limit(10)
      .then(({ data }) => setNearby((data as unknown as Profile[]) || []))
  }, [myProfile?.city, myId])

  const [trending, setTrending] = useState<Post[] | null>(null)
  const [suggested, setSuggested] = useState<Profile[] | null>(null)

  useEffect(() => {
    const loadDiscover = async () => {
      const [trendingRes, suggestedRes, followingRes] = await Promise.all([
        supabase
          .from('posts')
          .select('id')
          .eq('is_deleted', false)
          .order('created_at', { ascending: false })
          .in('audience', ['worldwide', 'both'])
.gte('created_at', new Date(Date.now() - 7 * 86400000).toISOString())
.limit(200),
        supabase
          .from('profiles')
          .select('id, username, full_name, avatar_url, city, country, bio, visibility')
          .eq('visibility', 'public')
          .neq('id', myId)
          .limit(6),
        supabase.from('follows').select('following_id').eq('follower_id', myId),
      ])
      const followingIds = new Set((followingRes.data || []).map((f) => f.following_id))
      setSuggested(((suggestedRes.data as unknown as Profile[]) || []).filter((p) => !followingIds.has(p.id)))
      if (!trendingRes.data || trendingRes.data.length === 0) {
        setTrending([])
        return
      }
      const ids = trendingRes.data.map((p) => p.id)
      const [likesRes, postsRes, commentsRes] = await Promise.all([
        supabase.from('likes').select('post_id').in('post_id', ids),
        supabase
          .from('posts')
          .select('*, profiles!posts_user_id_fkey (id, username, full_name, avatar_url, city, country, visibility), post_media (id, post_id, url, media_type, position)')
          .in('id', ids)
          .eq('is_deleted', false),
        supabase.from('comments').select('post_id').in('post_id', ids),
      ])
      const likeCounts = new Map<string, number>()
      for (const row of [...(likesRes.data || []), ...(commentsRes.data || [])]) likeCounts.set(row.post_id, (likeCounts.get(row.post_id) || 0) + 1)
      const sorted = ((postsRes.data as unknown as Post[]) || []).filter((p) => (likeCounts.get(p.id) || 0) >= 3).sort((a, b) => (likeCounts.get(b.id) || 0) - (likeCounts.get(a.id) || 0)).slice(0, 5)
      setTrending(await hydratePosts(sorted, myId))
    }
    loadDiscover()
  }, [myId])

  const trendingCity = trending?.[0]?.city || ''

  return (
    <>
      {node}
      <PageHeader title="Explore" subtitle="Find your next connection" />
      <main className="screen-content">
        <label className="search-box">
          <Icon name="search" size={20} />
          <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="People, places or communities" />
        </label>

        <button className="dating-entry" onClick={onOpenDating}>
          <span className="dating-entry-icon"><Icon name="heart" size={22} filled /></span>
          <span className="dating-entry-text"><strong>Dating</strong><small>Meet people near you · 18+</small></span>
          <Icon name="chevron" size={16} />
        </button>

        {query.trim() ? (
          <>
            <div className="message-filters">
              <button className={tab === 'people' ? 'active' : ''} onClick={() => setTab('people')}>People</button>
              <button className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>Posts</button>
              <button className={tab === 'communities' ? 'active' : ''} onClick={() => setTab('communities')}>Communities</button>
            </div>
            {error && <ErrorBlock message={error} onRetry={search} />}
            {!error && people === null && <LoadingBlock label="Searching…" />}
            {tab === 'people' && people !== null && (
              people.length === 0
                ? <EmptyBlock title="No people found" hint={`No member matches “${query}”.`} />
                : <section className="people-grid">
                    {people.map((person) => <PersonCard key={person.id} person={person} onOpenProfile={onOpenProfile} />)}
                  </section>
            )}
            {tab === 'posts' && posts !== null && (
              posts.length === 0
                ? <EmptyBlock title="No posts found" hint={`Nothing matches “${query}”.`} />
                : <section className="feed-list">{posts.map((post) => <PostCard post={post} key={post.id} myId={myId} onOpenProfile={onOpenProfile} onUpdate={(updated) => setPosts((list) => list?.map((p) => (p.id === updated.id ? updated : p)) || [])} />)}</section>
            )}
            {tab === 'communities' && communities !== null && (
              communities.length === 0
                ? <EmptyBlock title="No communities found" hint={`Nothing matches “${query}”.`} />
                : <section className="community-list">{communities.map((community) => <CommunityRow key={community.id} community={community} onOpen={onOpenCommunity} />)}</section>
            )}
          </>
        ) : (
          <>
            {trending === null && <LoadingBlock label="Loading trending…" />}
            {trending !== null && trending.length > 0 && (
              <section className="section-block">
                <div className="section-title"><div><p className="eyebrow">HAPPENING NOW</p><h2>Trending worldwide</h2></div></div>
                {trending.map((p, i) => (
  <button key={p.id} type="button" className="trend-card" onClick={() => window.dispatchEvent(new CustomEvent('aykeed:open-post', { detail: p.id }))}
    <b>{i + 1}</b>
    <span>
      <small>{p.profiles?.full_name || 'Member'}</small>
      <strong>{p.caption || 'Photo post'}</strong>
      <small>♥ {p.like_count} · 💬 {p.comment_count}</small>
    </span>
    {p.post_media?.[0]?.media_type === 'image' && <img src={p.post_media[0].url} alt="" />}
  </button>
))}
</section>
)}
            {nearby !== null && nearby.length > 0 && (
              <section className="section-block">
                <div className="section-title"><div><p className="eyebrow">NEAR YOU</p><h2>Members in {myProfile?.city}</h2></div></div>
                <div className="people-grid">{nearby.slice(0, 6).map((person) => <PersonCard key={person.id} person={person} onOpenProfile={onOpenProfile} />)}</div>
              </section>
            )}

            {suggested !== null && suggested.length > 0 && (
              <section className="section-block">
                <div className="section-title"><h2>People to know</h2></div>
                <div className="people-grid">{suggested.map((person) => <PersonCard key={person.id} person={person} onOpenProfile={onOpenProfile} />)}</div>
              </section>
            )}

            <section className="section-block">
              <div className="section-title"><h2>Explore by place</h2></div>
              <div className="place-list">
                <button onClick={() => setQuery(myProfile?.city || 'Lisbon')}>{myProfile?.city || 'Your city'} <span>{nearby?.length || 0} members</span></button>
                <button onClick={() => setQuery('Lisbon')}>Lisbon <span>active</span></button>
                <button onClick={() => setQuery('London')}>London <span>active</span></button>
              </div>
            </section>
          </>
        )}
      </main>
    </>
  )
}

function PersonCard({ person, onOpenProfile }: { person: Profile; onOpenProfile: (userId: string) => void }) {
  return (
    <article className="person-card" onClick={() => onOpenProfile(person.id)}>
      <Avatar src={person.avatar_url} name={person.full_name} size={58} />
      <strong>{person.full_name}</strong>
      <span>{person.city || person.username}</span>
      <button>View</button>
    </article>
  )
}

export function CommunityRow({ community, onOpen }: { community: Community; onOpen: (community: Community) => void }) {
  return (
    <article className="community-card" onClick={() => onOpen(community)}>
      {community.image_url && <img src={community.image_url} alt="" />}
      <div className="community-info">
        <div>
          <strong>{community.name}</strong>
          <span><Icon name="users" size={12} /> {community.member_count} members</span>
        </div>
        <button>Open</button>
      </div>
    </article>
  )
}
