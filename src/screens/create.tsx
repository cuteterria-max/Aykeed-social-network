import { useState } from 'react'
import { Icon } from '../lib/icons'
import { supabase, type Profile } from '../lib/supabase'
import { uploadToMediaBucket } from '../lib/data'
import { PageHeader, Avatar, useToast } from '../components/shared'

export function CreateScreen({ profile, myId, onBack, onPublished }: {
  profile: Profile | null
  myId: string
  onBack: () => void
  onPublished: () => void
}) {
  const [caption, setCaption] = useState('')
  const [audience] = useState<'local' | 'worldwide'>('worldwide')
  const [files, setFiles] = useState<File[]>([])
  const [locationChoice, setLocationChoice] = useState<'auto' | 'custom'>('auto')
  const [shareLocation, setShareLocation] = useState(true)
  const [customCity, setCustomCity] = useState('')
  const [customCountry, setCustomCountry] = useState('')
  const [preview, setPreview] = useState<string | null>(null)
  const [publishing, setPublishing] = useState(false)
  const { show, node } = useToast()

  const city = locationChoice === 'auto' ? profile?.city || '' : customCity.trim()
  const country = locationChoice === 'auto' ? profile?.country || '' : customCountry.trim()

  const onFiles = (selected: FileList | null) => {
    const list = Array.from(selected || []).slice(0, 4)
    setFiles(list)
    if (list[0]) setPreview(URL.createObjectURL(list[0]))
    else setPreview(null)
  }

  const publish = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!caption.trim()) return
    setPublishing(true)
    const { data: post, error: postError } = await supabase
      .from('posts')
      .insert({ caption: caption.trim(), audience, city: shareLocation ? city : '', country: shareLocation ? country : '', share_location: shareLocation })
      .select('id')
      .single()
    if (postError || !post) {
      setPublishing(false)
      show(postError?.message || 'Could not publish your post')
      return
    }
    for (let index = 0; index < files.length; index += 1) {
      const { url, error } = await uploadToMediaBucket(myId, files[index])
      if (error || !url) {
        setPublishing(false)
        show(error || 'A photo failed to upload')
        return
      }
      await supabase.from('post_media').insert({
        post_id: post.id,
        url,
        media_type: files[index].type.startsWith('video') ? 'video' : 'image',
        position: index,
      })
    }
    setPublishing(false)
    onPublished()
  }

  return (
    <>
      {node}
      <PageHeader title="Create post" subtitle="Share with your network" action={<button className="text-button" onClick={onBack}>Cancel</button>} />
      <main className="screen-content create-screen">
        <form onSubmit={publish}>
          <div className="composer">
            <Avatar src={profile?.avatar_url} name={profile?.full_name} size={46} />
            <div><strong>{profile?.full_name || 'You'}</strong><span><Icon name="pin" size={13} /> {shareLocation ? (city || country ? `${city}${country ? `, ${country}` : ''}` : 'No location set') : 'Location hidden'}</span></div>
          </div>
          <textarea value={caption} onChange={(event) => setCaption(event.target.value)} placeholder="What's happening around you?" autoFocus />
          {preview && <img className="post-preview" src={preview} alt="" />}
          <div className="composer-tools">
            <label>
              <input type="file" accept="image/*,video/*" multiple hidden onChange={(event) => onFiles(event.target.files)} />
              <Icon name="image" /><span>Photo{files.length > 1 ? `s (${files.length})` : ''}</span>
            </label>
            <button type="button" onClick={() => setLocationChoice(locationChoice === 'auto' ? 'custom' : 'auto')}>
              <Icon name="pin" /><span>{locationChoice === 'auto' ? 'My location' : 'Other place'}</span>
            </button>
          </div>
          {locationChoice === 'custom' && (
            <section className="form-section">
              <div className="section-title"><div><p className="eyebrow">POST LOCATION</p><h2>Where are you posting from?</h2></div></div>
              <div className="field-row">
                <label className="auth-field"><span>City</span><input value={customCity} onChange={(event) => setCustomCity(event.target.value)} placeholder="Lisbon" /></label>
                <label className="auth-field"><span>Country</span><input value={customCountry} onChange={(event) => setCustomCountry(event.target.value)} placeholder="Portugal" /></label>
              </div>
            </section>
          )}
          <section className="form-section">
            <div className="section-title"><div><p className="eyebrow">POST LOCATION</p><h2>Show your location on this post?</h2></div></div>
            <div className="setting-row">
              <div><strong>Share post location</strong><small>{shareLocation ? 'Members will see the city and country on this post.' : 'This post will not show any location label, and it will not appear in other members\' Local feeds.'}</small></div>
              <button type="button" className={shareLocation ? 'toggle on' : 'toggle'} onClick={() => setShareLocation(!shareLocation)} aria-pressed={shareLocation} aria-label="Toggle post location sharing"><span /></button>
            </div>
          </section>
          <section className="form-section">
            <div className="section-title"><div><p className="eyebrow">AUDIENCE</p><h2>Who can see this?</h2></div></div>
            <div className="audience-options">
              <button type="button" className={audience === 'local' ? 'selected' : ''} onClick={() => setAudience('local')}><span className="selection-icon"><Icon name="pin" /></span><span><strong>Local</strong><small>People {profile?.city ? `near ${profile.city}` : 'near you'}</small></span><i>{audience === 'local' && <Icon name="check" size={15} />}</i></button>
              <button type="button" className={audience === 'worldwide' ? 'selected' : ''} onClick={() => setAudience('worldwide')}><span className="selection-icon"><Icon name="globe" /></span><span><strong>Worldwide</strong><small>People everywhere</small></span><i>{audience === 'worldwide' && <Icon name="check" size={15} />}</i></button>
            </div>
          </section>
          <div className="audience-summary">
            <Icon name={audience === 'local' ? 'pin' : 'globe'} />
            <span>This post will be shared with <strong>{audience === 'local' ? (profile?.city ? `people near ${profile.city}` : 'people near you') : 'people worldwide'}</strong>.</span>
          </div>
          <button className="publish-button" type="submit" disabled={publishing || !caption.trim()}>
            {publishing ? 'Publishing…' : <>Publish post <Icon name="send" size={19} /></>}
          </button>
        </form>
      </main>
    </>
  )
}
