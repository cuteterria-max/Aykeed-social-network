import { viewPhoto } from '../lib/view-photo'
import { useState, useEffect } from 'react'
import { Icon } from '../lib/icons'
import { supabase, type Community, type Profile, type CommunityPost, type CommunityMember, type JoinRequest } from '../lib/supabase'
import { uploadToMediaBucket, timeAgo } from '../lib/data'
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, ActionModal, useToast } from '../components/shared'
import {
fetchUpcomingEvents,
createGamingEvent,
toggleEventRsvp,
deleteGamingEvent,
type GamingEvent,
} from '../lib/gamingEvents'

const CATEGORIES = ['general', 'sports', 'gaming', 'music', 'food', 'technology', 'business', 'art', 'travel', 'education', 'health', 'other']

export function CommunitiesScreen({ myId, onOpenCommunity }: { myId: string; onOpenCommunity: (community: Community) => void }) {
const [tab, setTab] = useState<'groups' | 'pages'>('groups')
const [state, setState] = useState<{ communities: Community[] | null; error: string | null }>({ communities: null, error: null })
const [createOpen, setCreateOpen] = useState(false)
const [query, setQuery] = useState('')
const { show, node } = useToast()

const [events, setEvents] = useState<GamingEvent[]>([])
const [eventsLoading, setEventsLoading] = useState(false)
const [showAddEvent, setShowAddEvent] = useState(false)
const [eventTitle, setEventTitle] = useState('')
const [eventStartsAt, setEventStartsAt] = useState('')
const [eventLocation, setEventLocation] = useState('')
const [eventCommunityId, setEventCommunityId] = useState('')
const [eventNotes, setEventNotes] = useState('')
const [eventBusy, setEventBusy] = useState(false)
const [rsvpBusyId, setRsvpBusyId] = useState<string | null>(null)
const [attendeesEvent, setAttendeesEvent] = useState<GamingEvent | null>(null)

const load = async () => {
const { communities, error } = await fetchAllCommunities(myId)
setState({ communities: error ? [] : communities, error })
}

const loadEvents = async () => {
setEventsLoading(true)
try { setEvents(await fetchUpcomingEvents()) } catch { setEvents([]) } finally { setEventsLoading(false) }
}

useEffect(() => { load(); loadEvents() }, [])

const mine = state.communities?.filter((c) => c.joined_by_me) || []
const discover = state.communities?.filter((c) => !c.joined_by_me) || []
const search = query.trim().toLowerCase()
const matches = (c: Community) =>
c.name.toLowerCase().includes(search) || c.description.toLowerCase().includes(search) ||
c.category.toLowerCase().includes(search) || c.location.toLowerCase().includes(search)
const shownMine = mine.filter(matches)
const shownDiscover = discover.filter(matches)

const gamingGroups = (state.communities ?? []).filter((c) => {
const raw = c as { topic?: string; category?: string }
const tag = (raw.topic || raw.category || '').toLowerCase()
return tag.includes('gam') || /ea sports|fc |cod|pubg|mobile|gaming/i.test(c.name)
})

const handleCreateEvent = async (e: React.FormEvent) => {
e.preventDefault()
if (!eventTitle.trim() || !eventStartsAt || eventBusy) return
setEventBusy(true)
try {
const created = await createGamingEvent({
title: eventTitle.trim(),
starts_at: new Date(eventStartsAt).toISOString(),
location: eventLocation.trim() || null,
community_id: eventCommunityId || gamingGroups[0]?.id || null,
notes: eventNotes.trim() || null,
created_by: myId,
})
setEvents((prev) => [...prev, created])
setEventTitle(''); setEventStartsAt(''); setEventLocation(''); setEventNotes(''); setShowAddEvent(false)
show('Event created.', 'success')
} catch (err) {
show(err instanceof Error ? err.message : 'Could not create event.')
} finally { setEventBusy(false) }
}

return (
<>
{node}
<PageHeader title="Communities" subtitle="Belong somewhere" action={<button className="icon-button blue" onClick={() => setCreateOpen(true)} aria-label="Create community"><Icon name="plus" /></button>} />
<main className="screen-content">
<div className="feed-tabs" role="tablist">
<button role="tab" aria-selected={tab === 'groups'} className={tab === 'groups' ? 'active' : ''} onClick={() => setTab('groups')}>Groups</button>
<button role="tab" aria-selected={tab === 'pages'} className={tab === 'pages' ? 'active' : ''} onClick={() => setTab('pages')}>Gaming Community</button>
</div>
<label className="search-box"><Icon name="search" size={20} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search communities by name, topic or city" /></label>
{state.error && <ErrorBlock message={state.error} onRetry={load} />}
{state.communities === null && !state.error && <LoadingBlock label="Loading communities…" />}
{tab === 'groups' ? (
<>
{shownMine.length > 0 && (<><div className="section-title"><div><p className="eyebrow">YOUR COMMUNITIES</p><h2>Groups you belong to</h2></div></div><section className="community-grid">{shownMine.map((c) => <CommunityCard key={c.id} community={c} onOpen={onOpenCommunity} joined />)}</section></>)}
<div className="section-title"><div><p className="eyebrow">DISCOVER</p><h2>Find new communities</h2></div></div>
<section className="community-grid">{shownDiscover.map((c) => <CommunityCard key={c.id} community={c} onOpen={onOpenCommunity} />)}</section>
{state.communities !== null && shownMine.length === 0 && shownDiscover.length === 0 && <EmptyBlock title={search ? 'No matches' : 'No communities yet'} hint={search ? 'Try a different search.' : 'Create the first one with the + button.'} />}
</>
) : (
<div className="gaming-hub">
<div className="gaming-hero">
<div><span className="gaming-eyebrow">Gaming Community</span><h3>Your next squad is here</h3><p>Pick a game group to jump into its feed, clips, and match lobbies.</p></div>
<button type="button" className="gaming-cta" onClick={() => setCreateOpen(true)}>+ Create group</button>
</div>
<section className="gaming-section">
<div className="gaming-section-head"><h4>Game groups</h4><span>{gamingGroups.length || 'Featured'}</span></div>
<div className="gaming-grid">
{gamingGroups.map((g) => (
<button key={g.id} type="button" className="gaming-card" onClick={() => onOpenCommunity?.(g)}>
<div className="gaming-card-top"><span className="gaming-badge">Live feed</span><span className="gaming-meta">{g.member_count ?? 0} members</span></div>
<strong>{g.name}</strong><p>{g.description || 'Match discussions, clips, and squad invites.'}</p>
</button>
))}
</div>
</section>
<section className="gaming-section">
<div className="gaming-section-head">
<h4>Upcoming events</h4>
<button type="button" className="gaming-event-toggle" onClick={() => setShowAddEvent((v) => !v)}>{showAddEvent ? '×' : '+ Add event'}</button>
</div>
{showAddEvent && (
<form className="gaming-event-form" onSubmit={handleCreateEvent}>
<input value={eventTitle} onChange={(e) => setEventTitle(e.target.value)} placeholder="Event title" required />
<input type="datetime-local" value={eventStartsAt} onChange={(e) => setEventStartsAt(e.target.value)} required />
<input value={eventLocation} onChange={(e) => setEventLocation(e.target.value)} placeholder="Lobby / location (optional)" />
<select value={eventCommunityId} onChange={(e) => setEventCommunityId(e.target.value)}>
<option value="">Any gaming group</option>
<option value="">Select community (optional)</option>
{(state.communities ?? []).map((g) => (
<option key={g.id} value={g.id}>{g.name}</option>
))}
</select>
<input value={eventNotes} onChange={(e) => setEventNotes(e.target.value)} placeholder="Notes (optional)" />
<button type="submit" disabled={eventBusy}>{eventBusy ? 'Saving…' : 'Save event'}</button>
</form>
)}
{eventsLoading ? <LoadingBlock label="Loading events…" /> : events.length === 0 ? <EmptyBlock title="No upcoming events" hint="Create one above to kick off the next match." /> : (
<div className="gaming-events">
{events.map((ev) => {
const dt = new Date(ev.starts_at)
const rsvps = ev.gaming_event_rsvps ?? []
const isGoing = rsvps.some((r) => r.user_id === myId)
const groupName = state.communities?.find((c) => c.id === ev.community_id)?.name
const names = rsvps.map((r) => r.profiles?.username ? `@${r.profiles.username}` : r.profiles?.full_name || (r.user_id === myId ? 'You' : null)).filter(Boolean) as string[]
return (
<div key={ev.id} className="gaming-event-row">
<div className="gaming-event-date"><strong>{dt.toLocaleDateString(undefined, { weekday: 'short' }).toUpperCase()}</strong><span>{dt.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}</span></div>
<div className="gaming-event-info">
<strong>{ev.title}</strong>
<span>{groupName || ''}{groupName && ev.location ? ' · ' : ''}{ev.location || ev.notes || ''}</span>
{names.length > 0 && <button type="button" className="gaming-attendees-btn" onClick={() => setAttendeesEvent(ev)}>View attendees ({names.length})</button>}
</div>
<div className="gaming-event-actions">
<button type="button" className={isGoing ? 'gaming-rsvp-btn going' : 'gaming-rsvp-btn'} style={isGoing ? { backgroundColor: '#16a34a', borderColor: '#16a34a', color: '#ffffff' } : undefined} disabled={rsvpBusyId === ev.id} onClick={async () => {
setRsvpBusyId(ev.id)
try {
const goingNow = await toggleEventRsvp(ev.id, isGoing)
const next = goingNow ? [...rsvps.filter((r) => r.user_id !== myId), { user_id: myId, profiles: { full_name: 'You' } }] : rsvps.filter((r) => r.user_id !== myId)
setEvents((prev) => prev.map((item) => item.id === ev.id ? { ...item, gaming_event_rsvps: next } : item))
} finally { setRsvpBusyId(null) }
}}>{isGoing ? 'Going' : 'RSVP'}</button>
{ev.created_by === myId && <button type="button" className="gaming-delete-btn" onClick={async () => { await deleteGamingEvent(ev.id); setEvents((prev) => prev.filter((item) => item.id !== ev.id)) }}>Delete</button>}
</div>
</div>
)
})}
</div>
)}
</section>
</div>
)}
</main>
{attendeesEvent && (
<ActionModal title={`${attendeesEvent.title} · ${(attendeesEvent.gaming_event_rsvps ?? []).length} going`} onClose={() => setAttendeesEvent(null)}>
<div className="gaming-attendees-list">
{(attendeesEvent.gaming_event_rsvps ?? []).map((r, idx) => {
const label = r.profiles?.username ? `@${r.profiles.username}` : r.profiles?.full_name || (r.user_id === myId ? 'You' : 'Player')
const isYou = r.user_id === myId
return (
<div key={r.user_id || idx} className="gaming-attendee-row">
<div className="gaming-attendee-left">
<div className={`gaming-attendee-avatar ${isYou ? 'is-you' : ''}`}>{label.replace('@', '').charAt(0).toUpperCase() || 'P'}</div>
<div className="gaming-attendee-info">
<span className="gaming-attendee-name">{label} {isYou && r.profiles?.username ? '(You)' : ''}</span>
<span className="gaming-attendee-sub">{isYou ? 'Host / You' : 'Squad member'}</span>
</div>
</div>
<span className="gaming-attendee-badge">Going</span>
</div>
)
})}
</div>
</ActionModal>
)}
{createOpen && <CreateCommunityModal myId={myId} onClose={() => setCreateOpen(false)} onCreated={() => { setCreateOpen(false); load() }} showError={show} />}
</>
)
}
async function fetchAllCommunities(myId: string): Promise<{ communities: Community[]; error: string | null }> {
  const [communitiesRes, membershipsRes, myMembershipsRes] = await Promise.all([
    supabase.from('communities').select('*').order('created_at', { ascending: false }),
       supabase.from('community_members').select('community_id'),
    supabase.from('community_members').select('community_id').eq('user_id', myId),
  ])
  if (communitiesRes.error) return { communities: [], error: communitiesRes.error.message }
  const countMap = new Map<string, number>()
    for (const row of (membershipsRes.data || []) as { community_id: string; total: number }[]) countMap.set(row.community_id, Number(row.total))
  const joinedSet = new Set((myMembershipsRes.data || []).map((m) => m.community_id))
  const list = (communitiesRes.data as Community[]).map((c) => ({
    ...c,
    member_count: countMap.get(c.id) || 0,
    joined_by_me: joinedSet.has(c.id),
  }))
  return { communities: list, error: null }
}

export function CommunityCard({ community, onOpen, joined }: { community: Community; onOpen: (community: Community) => void; joined?: boolean }) {
  return (
    <button className="community-card" onClick={() => onOpen(community)}>
      <div className="community-card-cover">
        {community.cover_url
          ? <img src={community.cover_url} alt="" />
          : <div className="community-card-cover-fallback">{community.name.charAt(0).toUpperCase()}</div>}
        {community.visibility === 'private' && <span className="community-privacy-chip"><Icon name="lock" size={11} /> Private</span>}
      </div>
      <div className="community-card-body">
        <div className="community-card-head">
          {community.image_url
            ? <img className="community-card-avatar" src={community.image_url} alt="" />
            : <span className="community-card-avatar avatar-fallback">{community.name.charAt(0).toUpperCase()}</span>}
          <div><strong>{community.name}</strong><small>{community.member_count} {community.member_count === 1 ? 'member' : 'members'}{community.location ? ` · ${community.location}` : ''}</small></div>
        </div>
        <p className="community-card-desc">{community.description || 'No description yet.'}</p>
        <div className="community-card-tags">
          <span>{community.category}</span>
          {joined && <span className="joined-chip">Joined</span>}
        </div>
      </div>
    </button>
  )
}

function CreateCommunityModal({ myId, onClose, onCreated, showError }: { myId: string; onClose: () => void; onCreated: () => void; showError: (message: string) => void }) {
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState('general')
  const [location, setLocation] = useState('')
  const [visibility, setVisibility] = useState<'public' | 'private'>('public')
  const [image, setImage] = useState<File | null>(null)
  const [cover, setCover] = useState<File | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length < 3) {
      setError('Community name must be at least 3 characters.')
      return
    }
    setSubmitting(true)
    setError('')
    let imageUrl = ''
    let coverUrl = ''
    if (image) {
      const { url, error: uploadError } = await uploadToMediaBucket(myId, image)
      if (uploadError || !url) { setSubmitting(false); setError(uploadError || 'Could not upload the profile picture'); return }
      imageUrl = url
    }
    if (cover) {
      const { url, error: uploadError } = await uploadToMediaBucket(myId, cover)
      if (uploadError || !url) { setSubmitting(false); setError(uploadError || 'Could not upload the cover photo'); return }
      coverUrl = url
    }
    const { data, error: insertError } = await supabase
      .from('communities')
      .insert({ name: name.trim(), description: description.trim(), image_url: imageUrl, cover_url: coverUrl, category, location: location.trim(), visibility })
      .select('id')
      .single()
    if (insertError || !data) {
      setSubmitting(false)
      setError(insertError?.message.includes('duplicate') ? 'A community with this name already exists.' : insertError?.message || 'Could not create community')
      return
    }
    const { error: memberError } = await supabase
      .from('community_members')
      .insert({ community_id: data.id, role: 'owner' })
    setSubmitting(false)
    if (memberError) {
      showError(memberError.message)
      return
    }
    onCreated()
  }

  return (
    <ActionModal title="Create community" onClose={onClose}>
      <form className="story-form" onSubmit={submit}>
        <label className="auth-field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} placeholder="e.g. Lisbon Founders" required />
        </label>
        <label className="auth-field">
          <span>Description</span>
          <textarea className="story-caption tall" value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What is this community about?" />
        </label>
        <label className="auth-field">
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((option) => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
          </select>
        </label>
        <label className="auth-field">
          <span>Location (city, optional)</span>
          <input value={location} onChange={(event) => setLocation(event.target.value)} placeholder="e.g. Lagos" />
        </label>
        <div className="audience-options">
          <button type="button" className={visibility === 'public' ? 'selected' : ''} onClick={() => setVisibility('public')}><span className="selection-icon"><Icon name="globe" /></span><span><strong>Public</strong><small>Anyone can find and join</small></span></button>
          <button type="button" className={visibility === 'private' ? 'selected' : ''} onClick={() => setVisibility('private')}><span className="selection-icon"><Icon name="lock" /></span><span><strong>Private</strong><small>Members approve requests</small></span></button>
        </div>
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setImage(event.target.files?.[0] || null)} />
          <Icon name="image" size={22} />
          <span>{image ? image.name : 'Profile picture (optional)'}</span>
        </label>
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setCover(event.target.files?.[0] || null)} />
          <Icon name="image" size={22} />
          <span>{cover ? cover.name : 'Cover photo (optional)'}</span>
        </label>
        {error && <p className="auth-error">{error}</p>}
        <button className="auth-primary" type="submit" disabled={submitting}>{submitting ? 'Creating…' : 'Create community'}</button>
      </form>
    </ActionModal>
  )
}

export function CommunityDetailScreen({ community, myId, onBack, onOpenProfile }: {
  community: Community
  myId: string
  onBack: () => void
  onOpenProfile: (userId: string) => void
}) {
  const [joined, setJoined] = useState(community.joined_by_me)
  const [posts, setPosts] = useState<CommunityPost[] | null>(null)
  const [members, setMembers] = useState<CommunityMember[] | null>(null)
  const [myRole, setMyRole] = useState<'owner' | 'admin' | 'member' | null>(community.owner_id === myId ? 'owner' : null)
  const [joinBusy, setJoinBusy] = useState(false)
  const [requests, setRequests] = useState<JoinRequest[]>([])
  const [tab, setTab] = useState<'feed' | 'members' | 'about'>('feed')
  const [draft, setDraft] = useState('')
  const [posting, setPosting] = useState(false)
  const [error, setError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const { show, node } = useToast()
  const isAdmin = myRole === 'owner' || myRole === 'admin'
  const isOwner = myRole === 'owner'

  const loadAll = async () => {
    const [postsRes, membersRes, requestsRes, myMembershipRes] = await Promise.all([
      supabase
        .from('community_posts')
        .select('*, profiles!community_posts_user_id_fkey (id, username, full_name, avatar_url)')
        .eq('community_id', community.id)
        .eq('is_deleted', false)
        .order('created_at', { ascending: false })
        .limit(50),
      supabase
        .from('community_members')
        .select('community_id, user_id, role, created_at, profiles!community_members_user_id_fkey (id, username, full_name, avatar_url)')
        .eq('community_id', community.id)
        .order('created_at', { ascending: true })
        .limit(200),
      supabase
        .from('community_join_requests')
        .select('community_id, user_id, status, created_at, profiles!community_join_requests_user_id_fkey (id, username, full_name, avatar_url)')
        .eq('community_id', community.id)
        .eq('status', 'pending')
        .order('created_at', { ascending: true }),
      supabase
        .from('community_members')
        .select('role')
        .eq('community_id', community.id)
        .eq('user_id', myId)
        .maybeSingle(),
    ])
    if (postsRes.error) {
      setError(postsRes.error.message)
      setPosts([])
    } else {
      const list = (postsRes.data as unknown as CommunityPost[]) || []
      const postIds = list.map((p) => p.id)
      if (postIds.length > 0) {
        const { data: comments } = await supabase.from('community_post_comments').select('post_id').in('post_id', postIds)
        const counts = new Map<string, number>()
        for (const row of comments || []) counts.set(row.post_id, (counts.get(row.post_id) || 0) + 1)
        for (const post of list) post.comment_count = counts.get(post.id) || 0
      }
      setPosts(list)
    }
    setMembers((membersRes.data as unknown as CommunityMember[]) || [])
    setRequests((requestsRes.data as unknown as JoinRequest[]) || [])
    if (!membersRes.error) {
      const mine = (membersRes.data as unknown as ({ role: 'owner' | 'admin' | 'member'; user_id: string })[])?.find((m) => m.user_id === myId)
      setMyRole(mine?.role || (community.owner_id === myId ? 'owner' : null))
      if (mine) setJoined(true)
    }
    void myMembershipRes
  }

  useEffect(() => { loadAll() }, [community.id])

  const requestToJoin = async () => {
    if (joinBusy) return
    setJoinBusy(true)
    if (community.visibility === 'public') {
      const { data, error } = await supabase.rpc('join_community', { p_community_id: community.id })
      if (error) {
        show(error.message.includes('approval') ? 'This community requires approval to join.' : 'Could not join right now. Please try again.')
        setJoinBusy(false)
        return
      }
      if (data === 'already_member') {
        setJoined(true)
        if (!myRole) setMyRole('member')
        show('You are already a member of this community.')
        setJoinBusy(false)
        return
      }
      setJoined(true)
      setMyRole((current) => current || 'member')
      show(`Joined ${community.name}`, 'success')
      setJoinBusy(false)
      return
    }
    const { error } = await supabase
      .from('community_join_requests')
      .insert({ community_id: community.id, user_id: myId, status: 'pending' })
    setJoinBusy(false)
    if (error) {
      show(error.message.includes('duplicate') ? 'You already requested to join.' : 'Could not send your request. Please try again.')
      return
    }
    show('Request sent. A community admin will review it.', 'success')
  }

  const leave = async () => {
    if (isOwner) { show('Owners cannot leave their own community. Delete it instead.'); return }
    const { error } = await supabase
      .from('community_members')
      .delete()
      .eq('community_id', community.id)
      .eq('user_id', myId)
    if (error) { show(error.message); return }
    setJoined(false)
    setMyRole(null)
    show(`Left ${community.name}`, 'success')
  }

  const approve = async (userId: string) => {
    const { error } = await supabase.rpc('approve_community_join_request', { p_community_id: community.id, p_user_id: userId })
    if (error) { show(error.message); return }
    setRequests((list) => list.filter((r) => r.user_id !== userId))
    loadAll()
    show('Request approved.', 'success')
  }

  const reject = async (userId: string) => {
    const { error } = await supabase
      .from('community_join_requests')
      .delete()
      .eq('community_id', community.id)
      .eq('user_id', userId)
    if (error) { show(error.message); return }
    setRequests((list) => list.filter((r) => r.user_id !== userId))
    show('Request rejected.')
  }

  const removeMember = async (userId: string) => {
    const { error } = await supabase
      .from('community_members')
      .delete()
      .eq('community_id', community.id)
      .eq('user_id', userId)
    if (error) { show(error.message); return }
    setMembers((list) => (list || []).filter((m) => m.user_id !== userId))
    show('Member removed.', 'success')
  }

  const makeAdmin = async (userId: string, admin: boolean) => {
    const { error } = await supabase
      .from('community_members')
      .update({ role: admin ? 'admin' : 'member' })
      .eq('community_id', community.id)
      .eq('user_id', userId)
    if (error) { show(error.message); return }
    setMembers((list) => (list || []).map((m) => (m.user_id === userId ? { ...m, role: admin ? 'admin' : 'member' } : m)))
    show(admin ? 'Moderator appointed.' : 'Moderator removed.', 'success')
  }

  const publish = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!draft.trim()) return
    setPosting(true)
    const { data, error } = await supabase
      .from('community_posts')
      .insert({ community_id: community.id, body: draft.trim() })
      .select('*, profiles!community_posts_user_id_fkey (id, username, full_name, avatar_url)')
      .single()
    setPosting(false)
    if (error || !data) {
      show(error?.message || 'Could not publish your post')
      return
    }
    setPosts((list) => [data as unknown as CommunityPost, ...(list || [])])
    setDraft('')
  }

  const deletePost = async (post: CommunityPost) => {
    const { error } = await supabase.from('community_posts').delete().eq('id', post.id)
    if (error) { show(error.message); return }
    setPosts((list) => (list || []).filter((p) => p.id !== post.id))
    show('Post removed.', 'success')
  }

  return (
    <>
      {node}
      <PageHeader title={community.name} subtitle={`${community.member_count} members · ${community.visibility}`} onBack={onBack} />
      <main className="screen-content">
        <section className="community-hero">
         <div className="community-hero-cover" onClick={() => viewPhoto(community.cover_url)} style={{ cursor: 'pointer' }}>
{community.cover_url
? <img src={community.cover_url} alt="" />
: (
<div className="community-hero-cover-fallback">
{(community.name?.trim() || 'G').charAt(0).toUpperCase()}
</div>
)}
</div>
<div className="community-hero-head">
{community.image_url
? <img className="community-hero-avatar" src={community.image_url} alt="" onClick={() => viewPhoto(community.image_url)} style={{ cursor: 'pointer' }} />
: (
<span className="community-hero-avatar avatar-fallback">
{(community.name?.trim() || 'G').charAt(0).toUpperCase()}
</span>
)}
          </div>
          <div className="community-hero-actions">
            {joined
              ? <button className={isOwner ? 'edit-button' : 'edit-button joined'} onClick={leave}>{isOwner ? 'You own this' : 'Leave'}</button>
              : <button className="edit-button primary" onClick={requestToJoin}>{community.visibility === 'public' ? 'Join' : 'Request to join'}</button>}
            {isAdmin && <button className="edit-button" onClick={() => setEditOpen(true)}>Edit community</button>}
            {isOwner && <button className="edit-button danger-outline" onClick={() => setConfirmDelete(true)}>Delete</button>}
          </div>
        </section>

        {!joined && community.visibility === 'private' && (
          <p className="field-hint">This is a private community. Your request to join will be reviewed by an admin. Posts and members stay hidden until you are approved.</p>
        )}

        {isAdmin && requests.length > 0 && (
          <section className="form-section">
            <div className="section-title"><div><p className="eyebrow">ADMIN</p><h2>Join requests ({requests.length})</h2></div></div>
            {requests.map((request) => (
              <div className="setting-row" key={request.user_id}>
                <div><strong>{request.profiles?.full_name || 'Member'}</strong><small>@{request.profiles?.username || 'unknown'}</small></div>
                <button className="settings-save small" onClick={() => approve(request.user_id)}>Approve</button>
                <button className="settings-save small ghost" onClick={() => reject(request.user_id)}>Reject</button>
              </div>
            ))}
          </section>
        )}

        <div className="profile-tabs">
          <button className={tab === 'feed' ? 'active' : ''} onClick={() => setTab('feed')}>Feed</button>
          <button className={tab === 'members' ? 'active' : ''} onClick={() => setTab('members')}>Members</button>
          <button className={tab === 'about' ? 'active' : ''} onClick={() => setTab('about')}>About</button>
        </div>

        {tab === 'feed' && (
          <section className="form-section">
            {joined ? (
              <form className="comment-form community-composer" onSubmit={publish}>
                <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder="Share something with the community…" />
                <button type="submit" disabled={posting || !draft.trim()}><Icon name="send" size={17} /></button>
              </form>
            ) : (
              <EmptyBlock title="Join to post" hint={`Join ${community.name} to publish posts here.`} />
            )}
            {error && <ErrorBlock message={error} onRetry={loadAll} />}
            {posts === null && !error && <LoadingBlock label="Loading posts…" />}
            {posts?.length === 0 && !error && <EmptyBlock title="No posts yet" hint="Be the first to share something." />}
            {posts?.map((post) => (
              <article className="post-card" key={post.id}>
                <div className="post-meta">
                  <button onClick={() => onOpenProfile(post.user_id)}><Avatar src={post.profiles?.avatar_url} name={post.profiles?.full_name} size={44} /></button>
                  <div className="post-author"><strong>{post.profiles?.full_name}</strong><span>{timeAgo(post.created_at)}</span></div>
                  {(post.user_id === myId || isAdmin) && (
                    <button
                      className="more-button"
                      aria-label="Delete post"
                      onClick={() => deletePost(post)}
                    ><Icon name="trash" size={17} /></button>
                  )}
                </div>
                <p className="post-copy">{post.body}</p>
                {post.image_url && <img className="post-image" src={post.image_url} alt="" />}
              </article>
            ))}
          </section>
        )}

        {tab === 'members' && (
          <section className="form-section">
            <div className="section-title"><div><p className="eyebrow">COMMUNITY</p><h2>Members ({members?.length || 0})</h2></div></div>
            {members === null && <LoadingBlock label="Loading members…" />}
            {members?.map((member) => (
              <div className="setting-row" key={member.user_id}>
                <button className="member-row" onClick={() => onOpenProfile(member.user_id)}>
                  <Avatar src={member.profiles?.avatar_url} name={member.profiles?.full_name} size={38} />
                  <div><strong>{member.profiles?.full_name || 'Member'}</strong><small>@{member.profiles?.username || 'unknown'} · {member.role}</small></div>
                </button>
                {isAdmin && member.user_id !== myId && member.role !== 'owner' && (
                  <>
                    <button className="settings-save small ghost" onClick={() => makeAdmin(member.user_id, member.role !== 'admin')}>
                      {member.role === 'admin' ? 'Remove mod' : 'Make mod'}
                    </button>
                    <button className="settings-save small danger" onClick={() => removeMember(member.user_id)}>Remove</button>
                  </>
                )}
              </div>
            ))}
          </section>
        )}

        {tab === 'about' && (
          <section className="about-panel">
            <p><strong>Category</strong><span>{community.category.charAt(0).toUpperCase() + community.category.slice(1)}</span></p>
            <p><strong>Location</strong><span>{community.location || 'Not specified'}</span></p>
            <p><strong>Visibility</strong><span>{community.visibility === 'public' ? 'Public — anyone can find and join' : 'Private — members approve join requests'}</span></p>
            <p><strong>Description</strong><span>{community.description || 'No description yet.'}</span></p>
            <p><strong>Created</strong><span>{new Date(community.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></p>
          </section>
        )}
      </main>

      {editOpen && (
        <EditCommunityModal
          community={community}
          myId={myId}
          isAdmin={isAdmin}
          onClose={() => setEditOpen(false)}
          onSaved={() => { setEditOpen(false); loadAll() }}
          showError={show}
        />
      )}
      {confirmDelete && (
        <ActionModal title="Delete community?" onClose={() => setConfirmDelete(false)}>
          <p className="modal-note">This permanently deletes {community.name}, its posts and its member list. This cannot be undone.</p>
          <div className="modal-actions">
            <button className="settings-save ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
            <button
              className="settings-save danger"
              onClick={async () => {
                const { error } = await supabase.from('communities').delete().eq('id', community.id)
                if (error) { show(error.message); return }
                setConfirmDelete(false)
                onBack()
              }}
            >Delete</button>
          </div>
        </ActionModal>
      )}
    </>
  )
}

function EditCommunityModal({ community, myId, isAdmin, onClose, onSaved, showError }: {
  community: Community
  myId: string
  isAdmin: boolean
  onClose: () => void
  onSaved: () => void
  showError: (message: string) => void
}) {
  const [name, setName] = useState(community.name)
  const [description, setDescription] = useState(community.description)
  const [category, setCategory] = useState(community.category)
  const [location, setLocation] = useState(community.location)
  const [visibility, setVisibility] = useState<'public' | 'private'>(community.visibility)
  const [image, setImage] = useState<File | null>(null)
  const [cover, setCover] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (name.trim().length < 3) { setError('Community name must be at least 3 characters.'); return }
    setSaving(true)
    setError('')
    const updates: Record<string, string> = {
      name: name.trim(),
      description: description.trim(),
      category,
      location: location.trim(),
      visibility,
    }
    if (image) {
      const { url, error: uploadError } = await uploadToMediaBucket(myId, image)
      if (uploadError || !url) { setSaving(false); setError(uploadError || 'Could not upload the profile picture'); return }
      updates.image_url = url
    }
    if (cover) {
      const { url, error: uploadError } = await uploadToMediaBucket(myId, cover)
      if (uploadError || !url) { setSaving(false); setError(uploadError || 'Could not upload the cover photo'); return }
      updates.cover_url = url
    }
    const { error: updateError } = await supabase.from('communities').update(updates).eq('id', community.id)
    setSaving(false)
    if (updateError) { setError(updateError.message); return }
    onSaved()
  }

  return (
    <ActionModal title="Edit community" onClose={onClose}>
      <form className="story-form" onSubmit={submit}>
        <label className="auth-field"><span>Name</span><input value={name} onChange={(event) => setName(event.target.value)} /></label>
        <label className="auth-field"><span>Description</span><textarea className="story-caption tall" value={description} onChange={(event) => setDescription(event.target.value)} /></label>
        <label className="auth-field">
          <span>Category</span>
          <select value={category} onChange={(event) => setCategory(event.target.value)}>
            {CATEGORIES.map((option) => <option key={option} value={option}>{option.charAt(0).toUpperCase() + option.slice(1)}</option>)}
          </select>
        </label>
        <label className="auth-field"><span>Location (city)</span><input value={location} onChange={(event) => setLocation(event.target.value)} /></label>
        {isAdmin && (
          <div className="audience-options">
            <button type="button" className={visibility === 'public' ? 'selected' : ''} onClick={() => setVisibility('public')}><span className="selection-icon"><Icon name="globe" /></span><span><strong>Public</strong><small>Anyone can join</small></span></button>
            <button type="button" className={visibility === 'private' ? 'selected' : ''} onClick={() => setVisibility('private')}><span className="selection-icon"><Icon name="lock" /></span><span><strong>Private</strong><small>Approval required</small></span></button>
          </div>
        )}
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setImage(event.target.files?.[0] || null)} />
          <Icon name="image" size={22} />
          <span>{image ? image.name : 'Change profile picture'}</span>
        </label>
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setCover(event.target.files?.[0] || null)} />
          <Icon name="image" size={22} />
          <span>{cover ? cover.name : 'Change cover photo'}</span>
        </label>
        {error && <p className="auth-error">{error}</p>}
        <button className="auth-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
    </ActionModal>
  )
}
