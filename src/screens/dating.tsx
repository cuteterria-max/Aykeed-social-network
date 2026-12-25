import { useEffect, useState, useRef, useCallback } from 'react'
import { supabase } from '../lib/supabase'
import { Icon } from '../lib/icons'
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, ActionModal, useToast } from '../components/shared'
import { uploadToMediaBucket } from '../lib/data'
import {
  type DatingProfile, type DatingMatch, type DatingMessage,
  ageFromBirthDate, fetchMyDatingProfile, fetchDiscovery, swipe,
  fetchMatches, fetchDatingMessages, sendDatingMessage,
} from '../lib/dating'

type DatingView = 'discover' | 'matches' | 'chat' | 'profile' | 'settings'

const INTENTIONS: Record<DatingProfile['intentions'], string> = {
  relationship: 'Looking for a relationship',
  something_casual: 'Something casual',
  friends: 'New friends',
  not_sure: 'Still figuring it out',
}

const GENDERS: { value: DatingProfile['gender']; label: string }[] = [
  { value: 'woman', label: 'Woman' },
  { value: 'man', label: 'Man' },
  { value: 'other', label: 'Other' },
]

export function DatingScreen({ myId, onBack, notification }: {
myId: string
onBack: () => void
notification: {
type: string
actor_id: string | null
conversation_id: string | null
} | null
}) {
  const [view, setView] = useState<DatingView>('discover')
  const [myDating, setMyDating] = useState<DatingProfile | null>(null)
  const [loaded, setLoaded] = useState(false)
  const [matchCelebration, setMatchCelebration] = useState<DatingMatch | null>(null)
  const [activeMatch, setActiveMatch] = useState<DatingMatch | null>(null)
 const [notificationProfile, setNotificationProfile] = useState<DatingProfile | null>(null);
const { show, node } = useToast();

  useEffect(() => {
    fetchMyDatingProfile(myId).then((p) => {
      setMyDating(p)
      setLoaded(true)
    })
  }, [myId])

  const saveProfile = (p: DatingProfile | null) => setMyDating(p)
  useEffect(() => {
if (!notification?.actor_id) return

const openNotification = async () => {
const { matches } = await fetchMatches(myId)

const matchedPerson = matches.find(
(m) => m.other?.user_id === notification.actor_id
)

if (notification.type === 'dating_message') {
if (matchedPerson) {
setActiveMatch(matchedPerson)
setView('chat')
} else {
show('Could not find this dating conversation.')
}
return
}

if (notification.type === 'dating_match') {
if (matchedPerson) {
setActiveMatch(matchedPerson)
setView('profile-view')
} else {
show('Could not find this match.')
}
return
}

if (notification.type === 'dating_like') {
const { data, error } = await supabase
.from('dating_profiles')
.select('*')
.eq('user_id', notification.actor_id)
.maybeSingle()

if (error || !data) {
show('Could not load this dating profile.')
return
}

setNotificationProfile(data as DatingProfile)
setView('profile-view')
}
}

openNotification()
}, [notification, myId])

  if (!loaded) {
    return <div className="dating-shell"><LoadingBlock label="Loading dating…" /></div>
  }

  return (
    <div className="dating-shell">
      {node}
      {view === 'discover' && (
        <DiscoverView
          myId={myId}
          myDating={myDating}
          onBack={onBack}
          onOpenProfileEditor={() => setView('profile')}
          onOpenSettings={() => setView('settings')}
          onOpenMatches={() => setView('matches')}
          onMatch={(m) => setMatchCelebration(m)}
          show={show}
        />
      )}
      {view === 'matches' && (
<>
<button
type="button"
onClick={() => setView('discover')}
style={{
display: 'inline-flex',
alignItems: 'center',
gap: 8,
padding: '10px 16px',
marginBottom: 16,
borderRadius: 10,
background: 'rgba(255,255,255,0.07)',
border: '1px solid rgba(255,255,255,0.14)',
color: '#e2e8f0',
fontSize: 14,
fontWeight: 600,
cursor: 'pointer'
}}
>
← Back to Discover
</button>

<MatchesView
myId={myId}
onOpenChat={(m) => {
setActiveMatch(m);
setView('chat');
}}
onOpenProfile={(m) => {
setActiveMatch(m);
setView('profile-view');
}}
/>
</>
)}
      {view === 'chat' && activeMatch && (
        <DatingChatView
          myId={myId}
          match={activeMatch}
          onBack={() => { setActiveMatch(null); setView('matches') }}
        />
      )}
{view === 'profile-view' && (notificationProfile || activeMatch?.other) && (() => {
const person = notificationProfile || activeMatch?.other!;

return (
<div className="dating-screen" style={{ padding: 16, maxWidth: 420, margin: '0 auto' }}>
<button
type="button"
onClick={() => {
setNotificationProfile(null);
setActiveMatch(null);
setView('discover');
}}
style={{
background: 'transparent',
border: 'none',
color: '#fff',
fontSize: 16,
cursor: 'pointer',
padding: '8px 0',
marginBottom: 12,
}}
>
← Back
</button>

<div style={{
background: 'rgba(255,255,255,0.06)',
borderRadius: 20,
padding: 16,
border: '1px solid rgba(255,255,255,0.1)',
}}>
{person.photos?.[0] && (
<img
src={person.photos[0]}
alt={person.first_name}
style={{
width: '100%',
maxHeight: 400,
objectFit: 'cover',
borderRadius: 16,
marginBottom: 12,
}}
/>
)}

<h2 style={{ margin: '0 0 4px', fontSize: 22 }}>
{person.first_name}, {ageFromBirthDate(person.birth_date)}
</h2>
<p style={{ margin: '0 0 4px', opacity: 0.8 }}>{person.city}</p>
<p style={{ margin: '0 0 12px', opacity: 0.7 }}>
{typeof person.distance_km === 'number'
? `${person.distance_km} km away`
: 'Distance unavailable'}
</p>
{person.bio && <p style={{ margin: '0 0 12px' }}>{person.bio}</p>}
{typeof person.distance_km === 'number'
? `${person.distance_km} km away`
: 'Distance unavailable'}
</p>
<p>{person.bio}</p>

<h3>Interests</h3>
<p>{person.interests?.join(' • ')}</p>

<p>{INTENTIONS[person.intentions]}</p>

{activeMatch && (
<button type="button" onClick={() => setView('chat')}>
Message
</button>
)}
</div>
);
})()}

{view === 'settings' && (
<DatingSettings
profile={myDating}
onBack={() => setView('discover')}
onSaved={saveProfile}
onDeleted={() => { saveProfile(null); setView('discover'); }}
show={show}
/>
)}

{activeMatch && view !== 'chat' && view !== 'matches' && view !== 'settings' && (
<div
style={{
display: 'flex',
justifyContent: 'space-between',
alignItems: 'center',
flexWrap: 'wrap',
gap: 8,
marginBottom: 12,
position: 'sticky',
top: 0,
zIndex: 10,
}}
>
<button
type="button"
aria-label="Back to matches"
onClick={() => {
setActiveMatch(null);
setView('matches');
}}
style={{
display: 'inline-flex',
alignItems: 'center',
justifyContent: 'center',
width: 42,
height: 42,
minWidth: 42,
borderRadius: '50%',
background: '#1e293b',
border: '1px solid rgba(255,255,255,0.2)',
color: '#ffffff',
fontSize: 25,
fontWeight: 500,
cursor: 'pointer',
flexShrink: 0,
}}
>
←
</button>

<button
type="button"
onClick={() => {
setView('chat');
}}
style={{
display: 'inline-flex',
alignItems: 'center',
justifyContent: 'center',
gap: 9,
padding: '12px 24px',
minHeight: 44,
borderRadius: 12,
background: '#2563eb',
border: '1px solid #3b82f6',
color: '#ffffff',
fontSize: 14,
fontWeight: 600,
cursor: 'pointer',
flexShrink: 0,
boxShadow: '0 4px 12px rgba(37,99,235,0.3)',
}}
>
✉ Message
</button>
</div>
)}

{activeMatch && view !== 'chat' && view !== 'matches' && view !== 'settings' && (
<div
className="dating-card"
style={{ maxWidth: 420, margin: '0 auto', overflow: 'hidden', borderRadius: 16 }}
>
{activeMatch.other.photos?.[0] ? (
<img
src={activeMatch.other.photos[0]}
alt={activeMatch.other.first_name || 'Match'}
style={{ width: '100%', height: 340, objectFit: 'cover', display: 'block' }}
/>
) : (
<div style={{ padding: 32, textAlign: 'center' }}>
<Avatar src={undefined} name={activeMatch.other.first_name} size={120} />
</div>
)}

<div style={{ padding: 16 }}>
<h2 style={{ margin: 0 }}>
{activeMatch.other.first_name || 'Match'}
{activeMatch.other.birth_date ? `, ${ageFromBirthDate(activeMatch.other.birth_date)}` : ''}
</h2>

{(activeMatch.other.city || (activeMatch.other.distance_km ?? activeMatch.distance_km) != null) && (
<div
style={{
display: 'flex',
alignItems: 'center',
gap: '6px',
marginTop: '4px',
fontSize: '12px',
lineHeight: 1.3,
letterSpacing: '0.01em',
color: 'rgba(255, 255, 255, 0.72)',
fontWeight: 500,
}}
>
{activeMatch.other.city && (
<span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
<Icon name="pin" size={12} />
{activeMatch.other.city}
</span>
)}
{activeMatch.other.city && (activeMatch.other.distance_km ?? activeMatch.distance_km) != null && (
<span style={{ opacity: 0.45 }}>•</span>
)}
{(activeMatch.other.distance_km ?? activeMatch.distance_km) != null && (
<span style={{ fontWeight: 400, color: 'rgba(255, 255, 255, 0.58)' }}>
{Math.round(activeMatch.other.distance_km ?? activeMatch.distance_km)} km away
</span>
)}
</div>
)}

<div style={{ margin: '6px 0 0', opacity: 0.8 }}>
{(() => {
const bio =
activeMatch.other.bio ??
activeMatch.other.about ??
activeMatch.other.tagline;

const rawDist = activeMatch.distance_km ?? activeMatch.distance;

const dist =
typeof rawDist === 'number'
? rawDist
: typeof rawDist === 'string' && rawDist.trim() !== ''
? Number(rawDist)
: NaN;

return (
<>
{bio?.trim() ? (
<p style={{ marginTop: 12, lineHeight: 1.5 }}>
{bio}
</p>
) : null}

{Number.isFinite(dist)
? ` · ${Math.round(dist)} km away`
: ''}
</>
);
})()}
</div>

{Boolean(activeMatch.other.bio?.trim()) && (
<p style={{ marginTop: 12, lineHeight: 1.5 }}>{activeMatch.other.bio}</p>
)}

{Array.isArray(activeMatch.other.interests) && activeMatch.other.interests.length > 0 && (
<div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
{activeMatch.other.interests.map((tag: string, i: number) => (
<span
key={`${tag}-${i}`}
style={{
padding: '4px 10px',
borderRadius: 999,
fontSize: 13,
background: 'rgba(255, 255, 255, 0.08)',
border: '1px solid rgba(255, 255, 255, 0.14)',
}}
>
{tag}
</span>
))}
</div>
)}

{activeMatch.other.intentions && (
<div
style={{
marginTop: 12,
opacity: 0.85,
display: 'flex',
alignItems: 'center',
gap: 6,
fontSize: 14,
}}
>
<span>♡</span>
<span>{INTENTIONS[activeMatch.other.intentions] || activeMatch.other.intentions}</span>
</div>
)}
</div>
</div>
)}
</div>
)}

/* ---------------- discover + swipe deck ---------------- */


function DiscoverView({
  myId, myDating, onBack, onOpenProfileEditor, onOpenSettings, onOpenMatches, onMatch, show,
}: {
  myId: string
  myDating: DatingProfile | null
  onBack: () => void
  onOpenProfileEditor: () => void
  onOpenSettings: () => void
  onOpenMatches: () => void
  onMatch: (match: DatingMatch) => void
  show: (message: string, tone?: 'success' | 'error') => void
}) {
  const [deck, setDeck] = useState<DatingProfile[] | null>(null)
  const [error, setError] = useState('')
  const [exiting, setExiting] = useState<{ id: string; dir: 'left' | 'right' } | null>(null)
  const [matchPreview, setMatchPreview] = useState<{ match: DatingMatch } | null>(null)
  const [prefOpen, setPrefOpen] = useState(false)
  const busy = useRef(false)

  const minAge = 18
  const [maxAge, setMaxAge] = useState(40)

  const loadDeck = useCallback(async () => {
    setError('')
    const { profiles, error: err } = await fetchDiscovery(minAge, maxAge)
    if (err) { setError(err); setDeck([]); return }
    setDeck(profiles)
  }, [maxAge])

  useEffect(() => { if (myDating?.is_active && !myDating.is_paused) loadDeck() }, [myDating?.is_active, myDating?.is_paused, loadDeck])

  const handleSwipe = async (target: DatingProfile, liked: boolean) => {
    if (busy.current) return
    busy.current = true
    setExiting({ id: target.user_id, dir: liked ? 'right' : 'left' })

    const { result, error: err } = await swipe(target.user_id, liked)
    window.setTimeout(() => {
      setDeck((list) => (list || []).filter((p) => p.user_id !== target.user_id))
      setExiting(null)
      busy.current = false
    }, 320)

    if (err) { show(err); return }
    if (result === 'matched' || result === 'already_matched') {
      onMatch({
        id: '',
        user_a: myId,
        user_b: target.user_id,
        created_at: new Date().toISOString(),
        other: {
          user_id: target.user_id,
          first_name: target.first_name,
          birth_date: target.birth_date,
          photos: target.photos,
          city: target.city,
        },
      })
    }
  }

  if (!myDating || !myDating.is_active) {
    return (
      <>
        <PageHeader title="Dating" subtitle="Find your match" onBack={onBack} />
        <main className="screen-content">
          <div className="dating-inactive">
            <span className="dating-inactive-icon"><Icon name="heart" size={40} filled /></span>
            <h2>Welcome to NEIGBOR Dating</h2>
            <p>
              Create a dating profile separate from your social account.
              Dating is strictly for people 18 and over. Only users who opt in
              appear here, and you can pause or delete your dating profile at any time.
            </p>
            <button className="dating-primary" onClick={onOpenProfileEditor}>Create dating profile</button>
          </div>
        </main>
      </>
    )
  }

  if (myDating.is_paused) {
    return (
      <>
        <PageHeader title="Dating" subtitle="Paused" onBack={onBack} />
        <main className="screen-content">
          <div className="dating-inactive">
            <span className="dating-inactive-icon"><Icon name="eye" size={36} /></span>
            <h2>Your dating profile is paused</h2>
            <p>You are hidden from discovery and nobody can match with you. Reactivate whenever you're ready.</p>
            <button className="dating-primary" onClick={onOpenSettings}>Dating settings</button>
          </div>
        </main>
      </>
    )
  }

  const top = deck?.[0]

  return (
    <>
      <PageHeader
        title="Dating"
        subtitle="Find your match"
        onBack={onBack}
        action={
          <div className="dating-header-actions">
            <button className="icon-button" onClick={onOpenMatches} aria-label="Matches"><Icon name="heart" size={20} /></button>
            <button className="icon-button" onClick={onOpenSettings} aria-label="Dating settings"><Icon name="settings" size={20} /></button>
          </div>
        }
      />
      <main className="screen-content">
        {prefOpen && (
          <div className="dating-prefs">
            <div className="dating-pref-row">
              <span>Show me ages up to</span>
              <input type="range" min={20} max={70} value={maxAge} onChange={(e) => setMaxAge(Number(e.target.value))} />
              <strong>{maxAge}</strong>
            </div>
            <button className="dating-ghost" onClick={() => { setPrefOpen(false); loadDeck() }}>Apply</button>
          </div>
        )}
        <button className="dating-prefs-toggle" onClick={() => setPrefOpen((o) => !o)}>
          <Icon name="search" size={14} /> Preferences
        </button>

        {error && <ErrorBlock message="Could not load profiles right now." onRetry={loadDeck} />}
        {deck === null && !error && <LoadingBlock label="Finding people…" />}

        {deck !== null && deck.length === 0 && !error && (
          <EmptyBlock title="You're all caught up" hint="No new people match your filters right now. Check back later." />
        )}

        {top && (
          <div className="dating-deck">
            <DatingCard
              profile={top}
              exiting={exiting?.id === top.user_id ? exiting.dir : null}
              onSwipe={(dir) => handleSwipe(top, dir === 'right')}
            />
            {deck[1] && (
              <div className="dating-card dating-card-behind" aria-hidden>
                <img src={deck[1].photos?.[0] || ''} alt="" />
              </div>
            )}
          </div>
        )}
      </main>
    </>
  )
}

function DatingCard({ profile, exiting, onSwipe }: {
  profile: DatingProfile
  exiting: 'left' | 'right' | null
  onSwipe: (dir: 'left' | 'right') => void
}) {
  const [dragX, setDragX] = useState(0)
  const [photoIndex, setPhotoIndex] = useState(0)
  const start = useRef<number | null>(null)
  const dragging = useRef(false)
  const age = ageFromBirthDate(profile.birth_date)
  const photos = profile.photos?.length ? profile.photos : ['']

  const onPointerDown = (e: React.PointerEvent) => {
    dragging.current = true
    start.current = e.clientX
  }
  const onPointerMove = (e: React.PointerEvent) => {
    if (!dragging.current || start.current === null) return
    setDragX(e.clientX - start.current)
  }
  const onPointerUp = () => {
    if (!dragging.current) return
    dragging.current = false
    start.current = null
    if (dragX > 90) { onSwipe('right'); setDragX(0); return }
    if (dragX < -90) { onSwipe('left'); setDragX(0); return }
    setDragX(0)
  }

  const exitClass = exiting ? (exiting === 'right' ? 'exit-right' : 'exit-left') : ''
  const likeOpacity = Math.min(Math.max(dragX / 90, 0), 1)
  const passOpacity = Math.min(Math.max(-dragX / 90, 0), 1)

  return (
    <div
      className={`dating-card ${exitClass}`}
      style={{ transform: `translateX(${dragX}px) rotate(${dragX / 24}deg)` }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerLeave={onPointerUp}
    >
      <div className="dating-card-photo">
        {photos[photoIndex] ? (
          <img src={photos[photoIndex]} alt={profile.first_name} draggable={false} />
        ) : (
          <div className="dating-photo-fallback">{profile.first_name.charAt(0).toUpperCase()}</div>
        )}
        <span className="dating-badge like" style={{ opacity: likeOpacity }}>LIKE</span>
        <span className="dating-badge pass" style={{ opacity: passOpacity }}>NOPE</span>
        {photos.length > 1 && (
          <div className="dating-photo-dots">
            {photos.map((_, i) => (
              <span key={i} className={i === photoIndex ? 'active' : ''} />
            ))}
          </div>
        )}
        {photos.length > 1 && (
          <>
            <button className="dating-photo-nav left" aria-label="Previous photo" onClick={(e) => { e.stopPropagation(); setPhotoIndex((i) => (i - 1 + photos.length) % photos.length) }}><Icon name="back" size={16} /></button>
            <button className="dating-photo-nav right" aria-label="Next photo" onClick={(e) => { e.stopPropagation(); setPhotoIndex((i) => (i + 1) % photos.length) }}><Icon name="chevron" size={16} /></button>
          </>
        )}
      </div>
      <div className="dating-card-info">
        <h3>{profile.first_name}, {age}</h3>
        {profile.city && <p className="dating-card-city"><Icon name="pin" size={12} /> {profile.city}</p>}
    {profile.distance_km != null && (
  <p className="dating-card-distance" style={{ fontSize: '12px', opacity: 0.75, fontWeight: 400, margin: '2px 0 0' }}>
    📍 {Math.round(profile.distance_km)} km away
  </p>
)}
        {profile.bio && <p className="dating-card-bio">{profile.bio}</p>}
        {profile.interests?.length > 0 && (
          <div className="dating-chips">
            {profile.interests.slice(0, 5).map((i) => <span key={i}>{i}</span>)}
          </div>
        )}
        <p className="dating-card-intent"><Icon name="heart" size={12} /> {INTENTIONS[profile.intentions]}</p>
      </div>
      <div className="dating-card-actions">
        <button className="dating-swipe pass" aria-label="Pass" onClick={() => onSwipe('left')}><Icon name="block" size={22} /></button>
        <button className="dating-swipe like" aria-label="Like" onClick={() => onSwipe('right')}><Icon name="heart" size={22} filled /></button>
      </div>
    </div>
  )
}

/* ---------------- matches ---------------- */

function MatchesView({ myId, onBack, onOpenChat, onOpenProfile }: {
  myId: string
  onBack: () => void
  onOpenChat: (m: DatingMatch) => void
  onOpenProfile: (profile: any) => void
}) {
  const [matches, setMatches] = useState<DatingMatch[] | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchMatches(myId).then(({ matches, error }) => {
      if (error) setError(error)
      setMatches(matches)
    })
  }, [myId])

  return (
    <>
      <PageHeader title="Matches" subtitle={`${matches?.length || 0} mutual likes`} onBack={onBack} />
      <main className="screen-content">
        {error && <ErrorBlock message={error} />}
        {matches === null && !error && <LoadingBlock label="Loading matches…" />}
        {matches !== null && matches.length === 0 && !error && (
          <EmptyBlock title="No matches yet" hint="Keep swiping — mutual likes show up here." />
        )}
        <div className="dating-match-list">
          {matches?.map((m) => (
          <button key={m.id} className="dating-match-row" onClick={() => onOpenChat?.(m)}>
<span onClick={(e) => { e.stopPropagation(); if (m.other) onOpenProfile?.(m); }} style={{ display: 'inline-flex', cursor: 'pointer' }}>
  <Avatar src={m.other?.photos?.[0]} name={m.other?.first_name} size={52} />
</span>
              <div className="dating-match-info">
                <strong>{m.other?.first_name || 'Match'}</strong>
                <span>{m.other?.city || 'Somewhere nearby'} · {m.other ? ageFromBirthDate(m.other.birth_date) : ''}</span>
              </div>
              <Icon name="chevron" size={16} />
            </button>
          ))}
        </div>
      </main>
    </>
  )
}

/* ---------------- chat ---------------- */

function DatingChatView({ myId, match, onBack }: {
  myId: string
  match: DatingMatch
  onBack: () => void
}) {
  const [messages, setMessages] = useState<DatingMessage[] | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const bottom = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    fetchDatingMessages(match.id).then(({ messages, error }) => {
      if (error) setError(error)
      setMessages(messages)
    })
  }, [match.id])

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages?.length])

  const send = async (e: React.FormEvent) => {
    e.preventDefault()
    const body = draft.trim()
    if (!body || sending) return
    setSending(true)
    const err = await sendDatingMessage(match.id, body)
    if (err) { setError(err); setSending(false); return }
    setDraft('')
    const { messages } = await fetchDatingMessages(match.id)
    setMessages(messages)
    setSending(false)
  }

  return (
    <>
      <PageHeader title={match.other?.first_name || 'Match'} subtitle="Say something nice" onBack={onBack} />
      <main className="screen-content dating-chat">
        {error && <ErrorBlock message={error} />}
        {messages === null && !error && <LoadingBlock label="Loading conversation…" />}
        {messages !== null && messages.length === 0 && !error && (
          <EmptyBlock title="You matched!" hint={`Send the first message to ${match.other?.first_name || 'them'}.`} />
        )}
        <div className="dating-chat-list">
          {messages?.map((m) => (
            <div key={m.id} className={`dating-bubble ${m.sender_id === myId ? 'mine' : ''}`}>
              {m.body}
            </div>
          ))}
          <div ref={bottom} />
        </div>
        <form className="dating-chat-composer" onSubmit={send}>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message…"
            maxLength={2000}
          />
          <button type="submit" disabled={sending || !draft.trim()} aria-label="Send"><Icon name="send" size={17} /></button>
        </form>
      </main>
    </>
  )
}

/* ---------------- profile editor ---------------- */

function ProfileEditor({ myId, profile, onBack, onSaved, show }: {
  myId: string
  profile: DatingProfile | null
  onBack: () => void
  onSaved: (p: DatingProfile | null) => void
  show: (message: string, tone?: 'success' | 'error') => void
}) {
  const [firstName, setFirstName] = useState(profile?.first_name || '')
  const [birthDate, setBirthDate] = useState(profile?.birth_date || '')
  const [gender, setGender] = useState<DatingProfile['gender']>(profile?.gender || 'other')
  const [preferredGender, setPreferredGender] = useState<DatingProfile['preferred_gender']>(profile?.preferred_gender || 'everyone')
  const [city, setCity] = useState(profile?.city || '')
  const [bio, setBio] = useState(profile?.bio || '')
  const [interests, setInterests] = useState((profile?.interests || []).join(', '))
  const [intentions, setIntentions] = useState<DatingProfile['intentions']>(profile?.intentions || 'not_sure')
  const [photos, setPhotos] = useState<string[]>(profile?.photos || [])
  const [uploading, setUploading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const maxBirth = new Date()
  maxBirth.setFullYear(maxBirth.getFullYear() - 18)
  const maxBirthStr = maxBirth.toISOString().slice(0, 10)

  const addPhoto = async (file: File) => {
    setUploading(true)
    setError('')
    const { url, error: err } = await uploadToMediaBucket(myId, file)
    setUploading(false)
    if (err || !url) { setError(err || 'Upload failed'); return }
    setPhotos((list) => [...list, url].slice(0, 6))
  }

  const removePhoto = (url: string) => setPhotos((list) => list.filter((p) => p !== url))

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const name = firstName.trim()
    if (!name) { setError('Please add your first name.'); return }
    if (!birthDate) { setError('Please add your date of birth.'); return }
    if (new Date(birthDate) > new Date(maxBirthStr)) { setError('Dating is strictly 18+. Please check your date of birth.'); return }

   setSaving(true)
setError("")

const payload = {
  first_name: name,
  birth_date: birthDate,
  gender,
  preferred_gender: preferredGender,
  city: city.trim(),
  bio: bio.trim(),
  interests: interests
   .split(',')
    .map((i) => i.trim().toLowerCase())
    .filter(Boolean)
    .slice(0, 10),
  intentions,
  photos,
  is_active: true,
  is_paused: false,
}

try {
  const { data, error: updateErr } = await supabase
   .from('dating_profiles')
    .update(payload)
   .eq('user_id', myId)
    .select()
    .maybeSingle()

  if (updateErr) {
    throw updateErr
  }

  let savedProfile = data

  if (!savedProfile) {
    const { data: inserted, error: insertErr } = await supabase
     .from('dating_profiles')
      .insert({
        ...payload,
        user_id: myId,
      })
      .select()
      .single()

    if (insertErr) {
      throw insertErr
    }

    savedProfile = inserted
  }

  setSaving(false)
  onSaved(savedProfile as unknown as DatingProfile)

  show(
    profile
      ? 'Dating profile updated.'
      : 'Dating profile created. You are now visible.',
    'success'
  )

  onBack()

} catch (error) {
  console.error('Dating profile save error:', error)

 const errorData = error as {
  message?: string
  details?: string
  hint?: string
  code?: string
} | null

const message =
  error instanceof Error
    ? error.message
    : errorData && typeof errorData === 'object'
      ? [
          errorData.message,
          errorData.details,
          errorData.hint,
          errorData.code,
        ].filter((value): value is string => Boolean(value)).join(' — ')
          || JSON.stringify(errorData)
      : String(errorData ?? 'Unable to save dating profile.')

setError(
  message.includes('18')
    ? 'Dating is strictly 18+. Please check your date of birth.'
    : message
)
  setError(
    message.includes('18')
      ? 'Dating is strictly 18+. Please check your date of birth.'
      : message
  )

  setSaving(false)
  return
}
  }

  return (
    <>
      <PageHeader title={profile ? 'Edit dating profile' : 'Create dating profile'} subtitle="18+ only" onBack={onBack} />
      <main className="screen-content">
        <form className="dating-form" onSubmit={submit}>
          <div className="dating-photo-grid">
            {photos.map((url) => (
              <div key={url} className="dating-photo-cell">
                <img src={url} alt="" />
                <button type="button" className="dating-photo-remove" onClick={() => removePhoto(url)} aria-label="Remove photo"><Icon name="trash" size={14} /></button>
              </div>
            ))}
            {photos.length < 6 && (
              <label className="dating-photo-add">
                <input type="file" accept="image/*" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) addPhoto(f) }} />
                <Icon name="camera" size={22} />
                <span>{uploading ? 'Uploading…' : 'Add photo'}</span>
              </label>
            )}
          </div>

          <label className="auth-field"><span>First name</span><input value={firstName} onChange={(e) => setFirstName(e.target.value)} maxLength={40} /></label>
          <label className="auth-field"><span>Date of birth (18+ only)</span><input type="date" value={birthDate} max={maxBirthStr} onChange={(e) => setBirthDate(e.target.value)} /></label>

          <div className="audience-options">
            {GENDERS.map((g) => (
              <button type="button" key={g.value} className={gender === g.value ? 'selected' : ''} onClick={() => setGender(g.value)}>
                <span><strong>{g.label}</strong><small>My gender</small></span>
              </button>
            ))}
          </div>

          <label className="auth-field">
            <span>Show me</span>
            <select value={preferredGender} onChange={(e) => setPreferredGender(e.target.value as DatingProfile['preferred_gender'])}>
              <option value="everyone">Everyone</option>
              <option value="woman">Women</option>
              <option value="man">Men</option>
              <option value="other">Other</option>
            </select>
          </label>

          <label className="auth-field"><span>City</span><input value={city} onChange={(e) => setCity(e.target.value)} maxLength={60} /></label>
          <label className="auth-field"><span>Bio</span><textarea className="story-caption" value={bio} onChange={(e) => setBio(e.target.value)} maxLength={500} placeholder="A short introduction…" /></label>
          <label className="auth-field"><span>Interests (comma separated)</span><input value={interests} onChange={(e) => setInterests(e.target.value)} placeholder="hiking, coffee, jazz" /></label>

          <label className="auth-field">
            <span>Looking for</span>
            <select value={intentions} onChange={(e) => setIntentions(e.target.value as DatingProfile['intentions'])}>
              {Object.entries(INTENTIONS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
          </label>

          {error && <p className="auth-error">{error}</p>}
          <button className="dating-primary" type="submit" disabled={saving || uploading}>
            {saving ? 'Saving…' : profile ? 'Save profile' : 'Create profile & start swiping'}
          </button>
          <p className="field-hint">By creating a dating profile you confirm you are 18 or older. Your profile is separate from your social account.</p>
        </form>
      </main>
    </>
  )
}

/* ---------------- settings ---------------- */

const settingsSectionLabel: React.CSSProperties = {
fontSize: 11, fontWeight: 600, letterSpacing: '0.08em',
textTransform: 'uppercase', color: 'rgba(255, 255, 255, 0.45)', margin: '16px 0 8px 4px',
}
const settingsCard: React.CSSProperties = {
background: 'rgba(255, 255, 255, 0.04)', border: '1px solid rgba(255, 255, 255, 0.08)',
borderRadius: 14, overflow: 'hidden',
}
const settingsRow: React.CSSProperties = {
display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12,
padding: '14px 16px', borderBottom: '1px solid rgba(255, 255, 255, 0.06)',
fontSize: 14, color: 'rgba(255, 255, 255, 0.9)',
}

function DatingSettings({ profile, onBack, onSaved, onDeleted, show }: {
profile: DatingProfile | null; onBack: () => void; onSaved: (p: DatingProfile | null) => void
onDeleted: () => void; show: (message: string, tone?: 'success' | 'error') => void
}) {
const [paused, setPaused] = useState(profile?.is_paused ?? false)
const [preferredGender, setPreferredGender] = useState<DatingProfile['preferred_gender']>(profile?.preferred_gender ?? 'everyone')
const [minAge, setMinAge] = useState(18)
const [maxAge, setMaxAge] = useState(40)
const [maxDistanceKm, setMaxDistanceKm] = useState(50)
const [showDistance, setShowDistance] = useState(true)
const [matchAlerts, setMatchAlerts] = useState(true)
const [messageAlerts, setMessageAlerts] = useState(true)
const [confirmDelete, setConfirmDelete] = useState(false)
const [busy, setBusy] = useState(false)

const updateProfileField = async (patch: Partial<DatingProfile>, successMsg: string) => {
if (!profile || busy) return
setBusy(true)
const { data, error } = await supabase.from('dating_profiles').update(patch).eq('user_id', profile.user_id).select().maybeSingle()
setBusy(false)
if (error || !data) { show('Could not save that setting. Try again.', 'error'); return }
const updated = data as unknown as DatingProfile
setPaused(Boolean(updated.is_paused)); setPreferredGender(updated.preferred_gender)
onSaved(updated); show(successMsg, 'success')
}

return (
<>
<PageHeader title="Dating settings" subtitle="Preferences, privacy & account" onBack={onBack} />
<main className="screen-content" style={{ paddingBottom: 32 }}>
<p style={{ ...settingsSectionLabel, marginTop: 4 }}>Discovery preferences</p>
<div style={settingsCard}>
<div style={settingsRow}>
<div><strong>Interested in</strong><div style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.5)' }}>Saved to your dating profile</div></div>
<select
value={preferredGender}
disabled={busy || !profile}
onChange={(e) => {
const next = e.target.value as DatingProfile['preferred_gender'];
setPreferredGender(next);
void updateProfileField(
{ preferred_gender: next },
'Discovery preference updated.'
);
}}
style={{
backgroundColor: '#1b2235',
color: '#f4f6fc',
border: '1px solid #39445f',
borderRadius: 8,
padding: '7px 12px',
fontSize: 13,
fontWeight: 500,
outline: 'none',
cursor: 'pointer'
}}
>
<option value="everyone" style={{ backgroundColor: '#1b2235', color: '#f4f6fc' }}>Everyone</option>
<option value="woman" style={{ backgroundColor: '#1b2235', color: '#f4f6fc' }}>Women</option>
<option value="man" style={{ backgroundColor: '#1b2235', color: '#f4f6fc' }}>Men</option>
<option value="other" style={{ backgroundColor: '#1b2235', color: '#f4f6fc' }}>Other</option>
</select>
</div>
<div style={settingsRow}>
<div><strong>Age range</strong><div style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.5)' }}>{minAge} – {maxAge} years</div></div>
<div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
<input type="number" min={18} max={maxAge} value={minAge} onChange={(e) => setMinAge(Math.max(18, Number(e.target.value) || 18))} style={{ width: 56, padding: '4px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.14)' }} />
<span style={{ opacity: 0.5 }}>to</span>
<input type="number" min={minAge} max={99} value={maxAge} onChange={(e) => setMaxAge(Math.min(99, Math.max(minAge, Number(e.target.value) || 40)))} style={{ width: 56, padding: '4px 6px', borderRadius: 6, background: 'rgba(255,255,255,0.08)', color: '#fff', border: '1px solid rgba(255,255,255,0.14)' }} />
</div>
</div>
<div style={{ ...settingsRow, borderBottom: 'none', flexDirection: 'column', alignItems: 'stretch' }}>
<div style={{ display: 'flex', justifyContent: 'space-between' }}><strong>Maximum distance</strong><span style={{ fontSize: 13, color: 'rgba(255, 255, 255, 0.65)' }}>{maxDistanceKm} km</span></div>
<input type="range" min={5} max={200} step={5} value={maxDistanceKm} onChange={(e) => setMaxDistanceKm(Number(e.target.value))} />
</div>
</div>
  <p style={settingsSectionLabel}>Privacy & notifications</p>
<div style={settingsCard}>
<label style={settingsRow}><span>Show my distance on profile</span><input type="checkbox" checked={showDistance} onChange={(e) => setShowDistance(e.target.checked)} /></label>
<label style={settingsRow}><span>New match alerts</span><input type="checkbox" checked={matchAlerts} onChange={(e) => setMatchAlerts(e.target.checked)} /></label>
<label style={{ ...settingsRow, borderBottom: 'none' }}><span>New message alerts</span><input type="checkbox" checked={messageAlerts} onChange={(e) => setMessageAlerts(e.target.checked)} /></label>
</div>
<p style={settingsSectionLabel}>Account</p>
<div style={settingsCard}>
<button type="button" disabled={busy || !profile} onClick={() => void updateProfileField({ is_paused: !paused }, !paused ? 'Dating profile paused. You are hidden.' : 'Dating profile reactivated.')} style={{ ...settingsRow, width: '100%', background: 'transparent', border: 'none', borderBottom: '1px solid rgba(255, 255, 255, 0.06)', cursor: 'pointer', textAlign: 'left' }}>
<div><strong>{paused ? 'Reactivate profile' : 'Pause my profile'}</strong><div style={{ fontSize: 12, color: 'rgba(255, 255, 255, 0.5)' }}>Hide from discovery without deleting. Your matches stay.</div></div>
<span style={{ color: 'rgba(255, 255, 255, 0.45)' }}>›</span>
</button>
<button type="button" disabled={!profile} onClick={() => setConfirmDelete(true)} style={{ ...settingsRow, width: '100%', background: 'transparent', border: 'none', borderBottom: 'none', cursor: 'pointer', textAlign: 'left', color: '#f87171' }}>
<div><strong>Delete dating profile</strong><div style={{ fontSize: 12, color: 'rgba(248, 113, 113, 0.7)' }}>Permanently removes your dating profile, matches, and chats.</div></div>
<span style={{ opacity: 0.6 }}>›</span>
</button>
</div>
</main>
{confirmDelete && (
<ActionModal title="Delete dating profile?" onClose={() => setConfirmDelete(false)}>
<p className="modal-note">This permanently removes your dating profile, and you will disappear from discovery. Your matches and chats will be removed. Your social account is not affected.</p>
<div className="modal-actions">
<button className="settings-save ghost" onClick={() => setConfirmDelete(false)}>Cancel</button>
<button className="settings-save danger" onClick={async () => {
if (!profile) return; setBusy(true)
await supabase.from('dating_matches').delete().or(`user_a.eq.${profile.user_id},user_b.eq.${profile.user_id}`)
const { error } = await supabase.from('dating_profiles').delete().eq('user_id', profile.user_id)
setBusy(false)
if (error) { show('Could not delete your dating profile. Try again.', 'error'); return }
setConfirmDelete(false); onDeleted(); show('Dating profile deleted.', 'success')
}}>Delete</button>
</div>
</ActionModal>
)}
</>
)
}