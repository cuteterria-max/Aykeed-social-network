import { useState, useEffect } from 'react'
import { Icon, type IconName } from '../lib/icons'
import { supabase, type Profile } from '../lib/supabase'
import { uploadToMediaBucket } from '../lib/data'
import { PageHeader, Avatar, LoadingBlock, useToast } from '../components/shared'
import { saveDatingCityCoordinates } from '../lib/location'

type Section = 'profile' | 'location' | 'communities' | 'privacy' | 'notifications' | 'security'

const SECTIONS: { key: Section; title: string; icon: IconName; subtitle: string }[] = [
  { key: 'profile', title: 'Profile', icon: 'users', subtitle: 'Name, bio and profile picture' },
  { key: 'location', title: 'Location', icon: 'pin', subtitle: 'Current and preferred places' },
  { key: 'communities', title: 'My Communities', icon: 'globe', subtitle: 'Communities you belong to' },
  { key: 'privacy', title: 'Privacy', icon: 'shield', subtitle: 'Visibility and blocked accounts' },
  { key: 'notifications', title: 'Notifications', icon: 'bell', subtitle: 'Choose what you are alerted about' },
  { key: 'security', title: 'Account & Security', icon: 'lock', subtitle: 'Password and active sessions' },
]

export function SettingsScreen({ profile, myId, onBack, onLogout, onProfileSaved, showError }: {
  profile: Profile | null
  myId: string
  onBack: () => void
  onLogout: () => void
  onProfileSaved: () => Promise<void>
  showError: (message: string) => void
}) {
  const [section, setSection] = useState<Section | null>(null)

  if (!profile) {
    return <><PageHeader title="Settings" onBack={onBack} /><main className="screen-content"><LoadingBlock label="Loading settings…" /></main></>
  }

  if (section) {
    const active = SECTIONS.find((s) => s.key === section)!
    return (
      <>
        <PageHeader title={active.title} subtitle={active.subtitle} onBack={() => setSection(null)} />
        <main className="screen-content settings-screen">
          <SectionPage section={section} profile={profile} myId={myId} onLogout={onLogout} onProfileSaved={onProfileSaved} showError={showError} />
        </main>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Settings" subtitle="Make NEIGBOR yours" onBack={onBack} />
      <main className="screen-content settings-screen">
        <div className="account-strip">
          <Avatar src={profile.avatar_url} name={profile.full_name} size={48} />
          <div><strong>{profile.full_name}</strong><span>{profile.email}</span></div>
          <span className="pro-badge">PRO</span>
        </div>
        <section className="settings-nav">
          {SECTIONS.map((item) => (
            <button key={item.key} onClick={() => setSection(item.key)}>
              <span className="settings-icon"><Icon name={item.icon} size={20} /></span>
              <span><strong>{item.title}</strong><small>{item.subtitle}</small></span>
              <Icon name="chevron" size={19} />
            </button>
          ))}
        </section>
        <button className="signout-button" onClick={onLogout}><Icon name="logout" size={16} /> Sign out</button>
        <p className="version">NEIGBOR · Version 1.0.0</p>
      </main>
    </>
  )
}

function SectionPage({ section, profile, myId, onLogout, onProfileSaved, showError }: {
  section: Section
  profile: Profile
  myId: string
  onLogout: () => void
  onProfileSaved: () => Promise<void>
  showError: (message: string) => void
}) {
  switch (section) {
    case 'profile': return <ProfileSettings profile={profile} myId={myId} onSaved={onProfileSaved} showError={showError} />
    case 'location': return <LocationSettings profile={profile} myId={myId} onSaved={onProfileSaved} showError={showError} />
    case 'privacy': return <PrivacySettings profile={profile} myId={myId} onSaved={onProfileSaved} showError={showError} />
    case 'notifications': return <NotificationSettings profile={profile} myId={myId} onSaved={onProfileSaved} showError={showError} />
    case 'security': return <SecuritySettings profile={profile} onLogout={onLogout} showError={showError} />
    case 'communities': return <CommunitySettings myId={myId} showError={showError} />
  }
}

function ProfileSettings({ profile, myId, onSaved, showError }: { profile: Profile; myId: string; onSaved: () => Promise<void>; showError: (message: string) => void }) {
  const [fullName, setFullName] = useState(profile.full_name)
  const [bio, setBio] = useState(profile.bio)
  const [avatarFile, setAvatarFile] = useState<File | null>(null)
  const [saving, setSaving] = useState(false)
  const { show, node } = useToast()

  const save = async () => {
    setSaving(true)
    let avatarUrl = profile.avatar_url
    if (avatarFile) {
      const { url, error } = await uploadToMediaBucket(myId, avatarFile)
      if (error || !url) { setSaving(false); showError(error || 'Upload failed'); return }
      avatarUrl = url
    }
    const { error } = await supabase.from('profiles').update({ full_name: fullName.trim(), bio: bio.trim(), avatar_url: avatarUrl }).eq('id', myId)
    setSaving(false)
    if (error) { showError(error.message); return }
    await onSaved()
    show('Profile saved.', 'success')
  }

  return (
    <div className="settings-form">
      {node}
      <label className="file-label">
        <input type="file" accept="image/*" hidden onChange={(event) => setAvatarFile(event.target.files?.[0] || null)} />
        <Icon name="camera" size={20} /><span>{avatarFile ? avatarFile.name : 'Change profile picture'}</span>
      </label>
      <label className="auth-field"><span>Full name</span><input value={fullName} onChange={(event) => setFullName(event.target.value)} /></label>
      <label className="auth-field"><span>Bio</span><textarea className="story-caption tall" value={bio} onChange={(event) => setBio(event.target.value)} /></label>
      <button className="settings-save" onClick={save} disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button>
    </div>
  )
}

function LocationSettings({ profile, myId, onSaved, showError }: { profile: Profile; myId: string; onSaved: () => Promise<void>; showError: (message: string) => void }) {
  const [sharing, setSharing] = useState(profile.location_sharing)
  const [city, setCity] = useState(profile.city)
  const [country, setCountry] = useState(profile.country)
  const [detecting, setDetecting] = useState(false)
  const { show, node } = useToast()

  const detect = async () => {
    if (!navigator.geolocation) {
      showError('Location is not available on this device or browser.')
      return
    }
    setDetecting(true)
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => {
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 12000 })
      })
      await supabase
        .from('profile_locations')
        .upsert({ user_id: myId, latitude: position.coords.latitude, longitude: position.coords.longitude, updated_at: new Date().toISOString() })
      const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${position.coords.latitude}&lon=${position.coords.longitude}&zoom=10&addressdetails=1`, { headers: { Accept: 'application/json' } })
      const data = await response.json().catch(() => ({ address: {} }))
      const address = data?.address || {}
      const nextCity = address.city || address.town || address.village || address.municipality || address.county || city
      const nextCountry = address.country || country
      await saveDatingCityCoordinates(myId, nextCity, nextCountry)
      setCity(nextCity)
      setCountry(nextCountry)
      const { error } = await supabase.from('profiles').update({ city: nextCity, country: nextCountry }).eq('id', myId)
      if (error) throw new Error(error.message)
      await onSaved()
      show('Location detected and saved.', 'success')
    } catch (err) {
      if (err instanceof GeolocationPositionError && err.code === err.PERMISSION_DENIED) {
        showError('Location permission was denied. Allow access in your browser settings and try again.')
      } else {
        showError(err instanceof Error && err.message ? err.message : 'Could not detect your location.')
      }
    }
    setDetecting(false)
  }

  const saveSharing = async (value: 'off' | 'city') => {
    setSharing(value)
    const { error } = await supabase.from('profiles').update({ location_sharing: value }).eq('id', myId)
    if (error) { setSharing(profile.location_sharing); showError(error.message); return }
    await onSaved()
  }

 const saveManual = async () => {
  const { error } = await supabase.from('profiles').update({ city: city.trim(), country: country.trim() }).eq('id', myId)
  if (error) { showError(error.message); return }

  const coordinates = await saveDatingCityCoordinates(myId, city.trim(), country.trim())

if (!coordinates) {
showError('Could not find or save coordinates for this city. Please check the city and country.')
return
}
   
  await onSaved()
  show('Location saved.', 'success')
}

  return (
    <div className="settings-form">
      {node}
      <div className="setting-row">
        <div><strong>Location sharing</strong><small>{sharing === 'city' ? 'Other members see your city and country only.' : 'You are hidden from location-based discovery.'}</small></div>
        <button className={sharing === 'city' ? 'toggle on' : 'toggle'} onClick={() => saveSharing(sharing === 'city' ? 'off' : 'city')} aria-label="Toggle location sharing" aria-pressed={sharing === 'city'}>
          <span />
        </button>
      </div>
      <button className="settings-save" onClick={detect} disabled={detecting}>{detecting ? 'Detecting…' : 'Detect my location'}</button>
      <p className="field-hint">Or set your location manually:</p>
      <div className="field-row">
        <label className="auth-field"><span>City</span><input value={city} onChange={(event) => setCity(event.target.value)} /></label>
        <label className="auth-field"><span>Country</span><input value={country} onChange={(event) => setCountry(event.target.value)} /></label>
      </div>
      <button className="settings-save" onClick={saveManual}>Save location</button>
      <p className="field-hint">Your exact GPS coordinates are private and never shown to other members.</p>
    </div>
  )
}

function PrivacySettings({ profile, myId, onSaved, showError }: { profile: Profile; myId: string; onSaved: () => Promise<void>; showError: (message: string) => void }) {
  const [visibility, setVisibility] = useState(profile.visibility)
  const [blocked, setBlocked] = useState<{ blocked_id: string; profiles: { username: string; full_name: string } | null }[]>([])
  const [loading, setLoading] = useState(true)

  const loadBlocked = async () => {
    const { data } = await supabase
      .from('blocks')
      .select('blocked_id, profiles!blocks_blocked_id_fkey (username, full_name)')
      .eq('blocker_id', myId)
    setBlocked((data as unknown as typeof blocked) || [])
    setLoading(false)
  }

  useEffect(() => { loadBlocked() }, [])

  const saveVisibility = async (value: 'public' | 'private') => {
    setVisibility(value)
    const { error } = await supabase.from('profiles').update({ visibility: value }).eq('id', myId)
    if (error) { setVisibility(profile.visibility); showError(error.message); return }
    await onSaved()
  }

  const unblock = async (blockedId: string) => {
    const { error } = await supabase.from('blocks').delete().eq('blocker_id', myId).eq('blocked_id', blockedId)
    if (error) { showError(error.message); return }
    setBlocked((list) => list.filter((b) => b.blocked_id !== blockedId))
  }

  return (
    <div className="settings-form">
      <div className="setting-row">
        <div><strong>Private account</strong><small>Only approved followers see your posts.</small></div>
        <button className={visibility === 'private' ? 'toggle on' : 'toggle'} onClick={() => saveVisibility(visibility === 'private' ? 'public' : 'private')} aria-label="Toggle private account" aria-pressed={visibility === 'private'}>
          <span />
        </button>
      </div>
      <p className="field-hint">Blocked members</p>
      {loading && <LoadingBlock label="Loading…" />}
      {!loading && blocked.length === 0 && <p className="field-hint">You haven't blocked anyone.</p>}
      {blocked.map((entry) => (
        <div className="setting-row" key={entry.blocked_id}>
          <div><strong>{entry.profiles?.full_name || 'Member'}</strong><small>@{entry.profiles?.username || 'unknown'}</small></div>
          <button className="settings-save small" onClick={() => unblock(entry.blocked_id)}>Unblock</button>
        </div>
      ))}
    </div>
  )
}

function NotificationSettings({ profile, myId, onSaved, showError }: { profile: Profile; myId: string; onSaved: () => Promise<void>; showError: (message: string) => void }) {
  const [prefs, setPrefs] = useState(profile.notification_prefs)

  const toggle = async (key: keyof typeof prefs) => {
    const next = { ...prefs, [key]: !prefs[key] }
    setPrefs(next)
    const { error } = await supabase.from('profiles').update({ notification_prefs: next }).eq('id', myId)
    if (error) { setPrefs(prefs); showError(error.message); return }
    await onSaved()
  }

  const rows: { key: keyof typeof prefs; label: string; hint: string }[] = [
    { key: 'likes', label: 'Likes', hint: 'Someone likes your post' },
    { key: 'comments', label: 'Comments & replies', hint: 'Someone comments or replies' },
    { key: 'follows', label: 'New followers', hint: 'Someone follows you' },
    { key: 'messages', label: 'Messages', hint: 'Someone sends you a message' },
    { key: 'communities', label: 'Communities', hint: 'Community activity' },
  ]

  return (
    <div className="settings-form">
      {rows.map((row) => (
        <div className="setting-row" key={row.key}>
          <div><strong>{row.label}</strong><small>{row.hint}</small></div>
          <button className={prefs[row.key] ? 'toggle on' : 'toggle'} onClick={() => toggle(row.key)} aria-label={`Toggle ${row.label}`} aria-pressed={Boolean(prefs[row.key])}><span /></button>
        </div>
      ))}
    </div>
  )
}

function SecuritySettings({ profile, onLogout, showError }: { profile: Profile; onLogout: () => void; showError: (message: string) => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirm, setConfirm] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNext, setShowNext] = useState(false)
  const [saving, setSaving] = useState(false)
  const [signingOutOthers, setSigningOutOthers] = useState(false)
  const { show, node } = useToast()

  const changePassword = async () => {
    if (next.length < 8 || !/[A-Za-z]/.test(next) || !/[0-9]/.test(next)) {
      showError('New password needs at least 8 characters, including a letter and a number.')
      return
    }
    if (next !== confirm) {
      showError('New passwords do not match.')
      return
    }
    setSaving(true)
    const reauth = await supabase.auth.signInWithPassword({ email: profile.email || '', password: current })
    if (reauth.error) {
      setSaving(false)
      showError('Your current password is not correct.')
      return
    }
    const { error } = await supabase.auth.updateUser({ password: next })
    setSaving(false)
    if (error) { showError(error.message); return }
    setCurrent('')
    setNext('')
    setConfirm('')
    show('Password updated.', 'success')
  }

  const signOutOthers = async () => {
    setSigningOutOthers(true)
    const { error } = await supabase.auth.signOut({ scope: 'others' })
    setSigningOutOthers(false)
    if (error) { showError(error.message); return }
    show('Signed out on all other devices.', 'success')
  }

  return (
    <div className="settings-form">
      {node}
      <p className="field-hint section-label">Password and login</p>
      <label className="auth-field">
        <span>Current password</span>
        <span className="password-input">
          <input type={showCurrent ? 'text' : 'password'} value={current} onChange={(event) => setCurrent(event.target.value)} autoComplete="current-password" />
          <button type="button" onClick={() => setShowCurrent(!showCurrent)} aria-label={showCurrent ? 'Hide password' : 'Show password'}><Icon name="eye" size={16} /></button>
        </span>
      </label>
      <label className="auth-field">
        <span>New password</span>
        <span className="password-input">
          <input type={showNext ? 'text' : 'password'} value={next} onChange={(event) => setNext(event.target.value)} placeholder="At least 8 characters" autoComplete="new-password" />
          <button type="button" onClick={() => setShowNext(!showNext)} aria-label={showNext ? 'Hide password' : 'Show password'}><Icon name="eye" size={16} /></button>
        </span>
      </label>
      <label className="auth-field"><span>Confirm new password</span><input type="password" value={confirm} onChange={(event) => setConfirm(event.target.value)} autoComplete="new-password" /></label>
      <button className="settings-save" onClick={changePassword} disabled={saving || !current || !next || !confirm}>{saving ? 'Updating…' : 'Change password'}</button>

      <p className="field-hint section-label">Account recovery</p>
      <div className="setting-row">
        <div><strong>Recovery email</strong><small>{profile.email || 'No email on file.'}</small></div>
      </div>
      <p className="field-hint">Password reset links are sent to this address. To change it, contact support from a signed-in account.</p>

      <p className="field-hint section-label">Security activity</p>
      <div className="setting-row">
        <div><strong>Active sessions</strong><small>NEIGBOR keeps you signed in on this device. Other browser sessions can be ended below.</small></div>
      </div>
      <button className="settings-save ghost" onClick={signOutOthers} disabled={signingOutOthers}>{signingOutOthers ? 'Signing out…' : 'Sign out other sessions'}</button>
      <p className="field-hint">Two-factor authentication and per-device session lists are not offered by the sign-in provider yet, so they are not shown here.</p>
    </div>
  )
}

function CommunitySettings({ myId, showError }: { myId: string; showError: (message: string) => void }) {
  const [memberships, setMemberships] = useState<{ communities: { id: string; name: string } }[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    supabase
      .from('community_members')
      .select('communities (id, name)')
      .eq('user_id', myId)
      .then(({ data, error }) => {
        if (error) showError(error.message)
        setMemberships((data as unknown as typeof memberships) || [])
        setLoading(false)
      })
  }, [])

  if (loading) return <LoadingBlock label="Loading…" />
  if (memberships.length === 0) return <p className="field-hint">You haven't joined any communities yet.</p>
  return (
    <div className="settings-form">
      {memberships.map((entry) => (
        <div className="setting-row" key={entry.communities.id}><div><strong>{entry.communities.name}</strong></div></div>
      ))}
    </div>
  )
}
