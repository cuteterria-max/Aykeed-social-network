import { createPortal } from 'react-dom'
import { viewPhoto } from '../lib/view-photo'
import { useState, useEffect } from 'react'
import { Icon } from '../lib/icons'
import { supabase, type Profile, type Post } from '../lib/supabase'
import { fetchPosts, hydratePosts, uploadToMediaBucket, PROFILE_COLUMNS } from '../lib/data'
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, ActionModal, useToast } from '../components/shared' 
import { PostCard } from '../components/post-card'

export function ProfileScreen({ profileId, myProfile, myId, onBack, onOpenSettings, onOpenProfile, navigate }: {
  profileId: string
  myProfile: Profile | null
  myId: string
  onBack: () => void
  onOpenSettings: () => void
  onOpenProfile: (userId: string) => void
  navigate: (screen: 'create') => void
}) {
  const isMe = profileId === myId
  const [profile, setProfile] = useState<Profile | null>(null)
  const [posts, setPosts] = useState<Post[] | null>(null)
  const [followCounts, setFollowCounts] = useState({ followers: 0, following: 0 })
  const [iFollow, setIFollow] = useState(false)
  const [error, setError] = useState('')
  const [editOpen, setEditOpen] = useState(false)
  const [tab, setTab] = useState<'posts' | 'about'>('posts')
  const { show, node } = useToast()

  const load = async () => {
    setError('')
    const [profileRes, postsRes, followersRes, followingRes, myFollowRes] = await Promise.all([
      supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', profileId).maybeSingle(),
      fetchPosts({ scope: 'worldwide', userId: profileId, limit: 20 }),
      supabase.from('follows').select('follower_id').eq('following_id', profileId),
      supabase.from('follows').select('following_id').eq('follower_id', profileId),
      supabase.from('follows').select('follower_id').eq('following_id', profileId).eq('follower_id', myId).maybeSingle(),
    ])
    if (profileRes.error) {
      setError(profileRes.error.message)
      setPosts([])
      return
    }
    if (!profileRes.data) {
      setError('This member could not be found.')
      setPosts([])
      return
    }
    setProfile(profileRes.data as Profile)
    const hydrated = await hydratePosts(postsRes.posts, myId)
    setPosts(hydrated)
    setFollowCounts({ followers: followersRes.data?.length || 0, following: followingRes.data?.length || 0 })
    setIFollow(Boolean(myFollowRes.data))
  }

  useEffect(() => { load() }, [profileId])

  const toggleFollow = async () => {
    if (iFollow) {
      const { error } = await supabase.from('follows').delete().eq('follower_id', myId).eq('following_id', profileId)
      if (error) { show(error.message); return }
      setIFollow(false)
      setFollowCounts((c) => ({ ...c, followers: c.followers - 1 }))
    } else {
      const { error } = await supabase.from('follows').insert({ follower_id: myId, following_id: profileId })
      if (error) { show(error.message); return }
      setIFollow(true)
      setFollowCounts((c) => ({ ...c, followers: c.followers + 1 }))
    }
  }

  const startChat = async () => {
    const [a, b] = [myId, profileId].sort()
    const { data: existing } = await supabase.from('conversations').select('*').eq('member_a', a).eq('member_b', b).maybeSingle()
    if (existing) {
      window.dispatchEvent(new CustomEvent('aykeed:open-chat', { detail: existing }))
      return
    }
    const { data: created, error } = await supabase.from('conversations').insert({ member_a: a, member_b: b }).select().single()
    if (error || !created) { show(error?.message || 'Could not start a chat'); return }
    window.dispatchEvent(new CustomEvent('aykeed:open-chat', { detail: created }))
  }

  if (error && !profile) {
    return <><PageHeader title="Profile" onBack={onBack} /><main className="screen-content"><ErrorBlock message={error} onRetry={load} /></main></>
  }

  if (!profile) {
    return <><PageHeader title="Profile" onBack={onBack} /><main className="screen-content"><LoadingBlock label="Loading profile…" /></main></>
  }

  return (
    <>
      {node}
      <PageHeader
        title={isMe ? 'Profile' : profile.full_name}
        onBack={onBack}
        action={isMe
          ? <button className="icon-button" onClick={onOpenSettings} aria-label="Settings"><Icon name="settings" /></button>
          : <ProfileMenu profileId={profile.id} myId={myId} username={profile.username} showError={show} />}
      />
      <main className="screen-content profile-screen">
        <section className="profile-hero">
          <div className="cover-photo" onClick={() => viewPhoto(profile.cover_url)} style={profile.cover_url ? { backgroundImage: `url(${profile.cover_url})`, cursor: 'pointer' } : undefined} />
<div className="profile-image-ring" onClick={() => viewPhoto(profile.avatar_url)}><Avatar src={profile.avatar_url} name={profile.full_name} size={94} /></div>
          <h1>{profile.full_name}</h1>
          <p className="username">@{profile.username} · <span>{profile.city || profile.country ? <><Icon name="pin" size={13} /> {[profile.city, profile.country].filter(Boolean).join(', ')}</> : 'Location not set'}</span></p>
          <p className="bio">{profile.bio || 'No bio yet.'}</p>
          <div className="profile-stats">
            <div><strong>{posts?.length || 0}</strong><span>Posts</span></div>
            <div><strong>{followCounts.followers}</strong><span>Followers</span></div>
            <div><strong>{followCounts.following}</strong><span>Following</span></div>
          </div>
          {isMe ? (
            <>
  <button className="edit-button" onClick={() => setEditOpen(true)}>Edit profile</button>
  <div style={{ display: 'flex', gap: 16, justifyContent: 'center', marginTop: 12 }}>
    <a href="https://wa.me/2349042825148" target="_blank" rel="noreferrer">WhatsApp support</a>
    <a href="mailto:adekanbitaiwo50@gmail.com">Email support</a>
  </div>
</>
          ) : (
            <div className="profile-actions">
              <button className={iFollow ? 'edit-button joined' : 'edit-button primary'} onClick={toggleFollow}>{iFollow ? 'Following' : 'Follow'}</button>
              <button className="edit-button" onClick={startChat}>Message</button>
            </div>
          )}
        </section>
        <div className="profile-tabs">
          <button className={tab === 'posts' ? 'active' : ''} onClick={() => setTab('posts')}>Posts</button>
          <button className={tab === 'about' ? 'active' : ''} onClick={() => setTab('about')}>About</button>
        </div>
        {tab === 'about' ? (
          <section className="about-panel">
            <p><strong>Username</strong><span>@{profile.username}</span></p>
            <p><strong>Location</strong><span>{[profile.city, profile.country].filter(Boolean).join(', ') || 'Not shared'}</span></p>
            <p><strong>Member since</strong><span>{new Date(profile.created_at).toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}</span></p>
            <p><strong>Bio</strong><span>{profile.bio || 'No bio yet.'}</span></p>
          </section>
        ) : (
          <section className="feed-list">
            {posts === null && <LoadingBlock label="Loading posts…" />}
            {posts !== null && posts.length === 0 && <EmptyBlock title={isMe ? 'You have no posts yet' : 'No posts yet'} hint={isMe ? 'Share your first moment.' : undefined} />}
            {posts?.map((post) => (
              <PostCard key={post.id} post={post} myId={myId} onOpenProfile={onOpenProfile} onUpdate={(updated) => setPosts((list) => list?.map((p) => (p.id === updated.id ? updated : p)) || [])} />
            ))}
          </section>
        )}
        {isMe && posts !== null && posts.length === 0 && (
          <button className="publish-button" onClick={() => navigate('create')}>Create your first post <Icon name="send" size={19} /></button>
        )}
      </main>
      {editOpen && (
        <EditProfileModal
          profile={profile}
          myId={myId}
          onClose={() => setEditOpen(false)}
          onSaved={async () => { setEditOpen(false); await load() }}
          showError={show}
        />
      )}
    </>
  )
}

function ProfileMenu({ profileId, myId, username, showError }: { profileId: string; myId: string; username: string; showError: (message: string) => void }) {
  const [open, setOpen] = useState(false)
  const [reportOpen, setReportOpen] = useState(false)
  const [reason, setReason] = useState('')
  const [blocked, setBlocked] = useState(false)

  useEffect(() => {
    supabase.from('blocks').select('blocked_id')
      .eq('blocker_id', myId).eq('blocked_id', profileId).maybeSingle()
      .then(({ data }) => setBlocked(Boolean(data)))
  }, [myId, profileId])

  const toggleBlock = async () => {
    const { error } = blocked
      ? await supabase.from('blocks').delete().eq('blocker_id', myId).eq('blocked_id', profileId)
      : await supabase.from('blocks').insert({ blocker_id: myId, blocked_id: profileId })
    setOpen(false)
    if (error) { showError(error.message); return }
    setBlocked(!blocked)
    showError(`${blocked ? 'Unblocked' : 'Blocked'} @${username}`)
  }

  const report = async () => {
    if (!reason.trim()) return
    const { error } = await supabase.from('reports').insert({ reporter_id: myId, reported_id: profileId, reason: reason.trim() })
    setReportOpen(false)
    setReason('')
    setOpen(false)
    if (error) showError(error.message)
    else showError('Report sent. Thank you.')
  }

  return (
    <div className="profile-menu">
      <button className="icon-button" onClick={() => setOpen(!open)} aria-label="More options"><Icon name="more" /></button>
      {open && (
        <div className="profile-menu-list">
          <button onClick={toggleBlock}><Icon name="block" size={16} /> {blocked ? 'Unblock' : 'Block'} @{username}</button>
          <button onClick={() => { setReportOpen(true); setOpen(false) }}><Icon name="flag" size={16} /> Report member</button>
        </div>
      )}
     {reportOpen && createPortal(
        <ActionModal title={`Report @${username}`} onClose={() => setReportOpen(false)}>
          <form className="story-form" onSubmit={(event) => { event.preventDefault(); report() }}>
            <textarea className="story-caption tall" value={reason} onChange={(event) => setReason(event.target.value)} placeholder="Tell us what's happening…" required />
            <button className="auth-primary" type="submit">Send report</button>
          </form>
        </ActionModal>, document.body
      )}
    </div>
  )
}

function EditProfileModal({ profile, myId, onClose, onSaved, showError }: {
  profile: Profile
  myId: string
  onClose: () => void
  onSaved: () => Promise<void>
  showError: (message: string) => void
}) {
  const [fullName, setFullName] = useState(profile.full_name)
  const [bio, setBio] = useState(profile.bio)
  const [city, setCity] = useState(profile.city)
  const [country, setCountry] = useState(profile.country)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [coverFile, setCoverFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (fullName.trim().length < 2) {
      setError('Please enter your name.')
      return
    }
    setSaving(true)
    setError('')
    let avatarUrl = profile.avatar_url
    let coverUrl = profile.cover_url
    if (avatarFile) {
      const { url, error } = await uploadToMediaBucket(myId, avatarFile)
      if (error || !url) { setSaving(false); setError(error || 'Avatar upload failed'); return }
      avatarUrl = url
    }
    if (coverFile) {
      const { url, error } = await uploadToMediaBucket(myId, coverFile)
      if (error || !url) { setSaving(false); setError(error || 'Cover upload failed'); return }
      coverUrl = url
    }
    const { error: updateError } = await supabase
      .from('profiles')
      .update({ full_name: fullName.trim(), bio: bio.trim(), city: city.trim(), country: country.trim(), avatar_url: avatarUrl, cover_url: coverUrl })
      .eq('id', myId)
    setSaving(false)
    if (updateError) { setError(updateError.message); return }
    await onSaved()
  }

  return (
    <ActionModal title="Edit profile" onClose={onClose}>
      <form className="story-form" onSubmit={submit}>
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setAvatarFile(event.target.files?.[0] || null)} />
          <Icon name="camera" size={20} /><span>{avatarFile ? avatarFile.name : 'Profile picture'}</span>
        </label>
        <label className="file-label">
          <input type="file" accept="image/*" hidden onChange={(event) => setCoverFile(event.target.files?.[0] || null)} />
          <Icon name="image" size={20} /><span>{coverFile ? coverFile.name : 'Cover photo'}</span>
        </label>
        <label className="auth-field"><span>Full name</span><input value={fullName} onChange={(event) => setFullName(event.target.value)} required /></label>
        <label className="auth-field"><span>Bio</span><textarea className="story-caption tall" value={bio} onChange={(event) => setBio(event.target.value)} placeholder="Tell people about yourself" /></label>
        <div className="field-row">
          <label className="auth-field"><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} placeholder="Lisbon" /></label>
          <label className="auth-field"><span>Country</span><input value={country} onChange={(event) => setCountry(event.target.value)} placeholder="Portugal" /></label>
        </div>
        {error && <p className="auth-error">{error}</p>}
        <button className="auth-primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
      </form>
    </ActionModal>
  )
}
