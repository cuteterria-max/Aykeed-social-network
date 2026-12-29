import { supabase } from './supabase'

export type DatingProfile = {
  user_id: string
  distance_km?: number | null
  first_name: string
  birth_date: string
  gender: 'woman' | 'man' | 'other'
  preferred_gender: 'everyone' | 'woman' | 'man' | 'other'
  city: string
  bio: string
  interests: string[]
  intentions: 'relationship' | 'something_casual' | 'friends' | 'not_sure'
  photos: string[]
  is_active: boolean
  is_paused: boolean
  created_at: string
  updated_at: string
}

export type DatingMatch = {
id: string
user_a: string
user_b: string
created_at: string
other: DatingProfile | null
}

export type DatingMessage = {
  id: string
  match_id: string
  sender_id: string
  body: string
  created_at: string
}

export function ageFromBirthDate(birthDate: string): number {
  const born = new Date(birthDate)
  const now = new Date()
  let age = now.getFullYear() - born.getFullYear()
  const m = now.getMonth() - born.getMonth()
  if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age--
  return age
}

export async function fetchMyDatingProfile(userId: string): Promise<DatingProfile | null> {
const { data, error } = await supabase
.from('dating_profiles')
.select('*')
.eq('user_id', userId)
.maybeSingle()

if (error) {
console.error('Dating profile fetch failed:', error.message)
throw error
}

return (data as unknown as DatingProfile) || null
}

export async function fetchDiscovery(
  minAge: number,
  maxAge: number,
): Promise<{ profiles: DatingProfile[]; error: string | null }> {
  const { data, error } = await supabase.rpc('dating_discovery_with_distance', {
    p_min_age: minAge,
    p_max_age: maxAge,
  })
  if (error) return { profiles: [], error: error.message }
  return { profiles: (data as unknown as DatingProfile[]) || [], error: null }
}

export async function swipe(
  targetId: string,
  liked: boolean,
): Promise<{ result: string; error: string | null }> {
  const { data, error } = await supabase.rpc('dating_swipe', {
    p_target_id: targetId,
    p_liked: liked,
  })
  if (error) return { result: '', error: 'Could not record that. Please try again.' }
  return { result: (data as unknown as string) || '', error: null }
}

export async function fetchMatches(myId: string): Promise<{ matches: DatingMatch[]; error: string | null }> {
const { data, error } = await supabase
.from('dating_matches')
.select('id, user_a, user_b, created_at')
.or(`user_a.eq.${myId},user_b.eq.${myId}`)
.order('created_at', { ascending: false })

if (error) return { matches: [], error: 'Could not load your matches.' }

const rows = (data as unknown as { id: string; user_a: string; user_b: string; created_at: string }[]) || []
const otherIds = rows.map((m) => (m.user_a === myId ? m.user_b : m.user_a))

const [{ data: profilesData }, { data: distData }] = await Promise.all([
supabase
.from('dating_profiles')
.select('*')
.in('user_id', otherIds.length > 0 ? otherIds : ['00000000-0000-0000-0000-000000000000']),
supabase.rpc('get_match_distances', {
p_user_ids: otherIds,
}),
])

const distanceMap = new Map<string, number | null>()
for (const d of (distData as unknown as DatingProfile[]) || []) {
distanceMap.set(d.user_id, d.distance_km ?? null)
}

const map = new Map<string, DatingProfile>()
for (const p of (profilesData as unknown as DatingProfile[]) || []) {
map.set(p.user_id, {
...p,
distance_km: distanceMap.get(p.user_id) ?? p.distance_km ?? null,
})
}

const matches = rows.map((m) => ({
...m,
other: map.get(m.user_a === myId ? m.user_b : m.user_a) || null,
}))
return { matches, error: null }
}

export async function fetchDatingMessages(matchId: string): Promise<{ messages: DatingMessage[]; error: string | null }> {
const { data, error } = await supabase
.from('dating_messages')
    .select('*')
    .eq('match_id', matchId)
    .order('created_at', { ascending: true })
    .limit(200)
  if (error) return { messages: [], error: 'Could not load this conversation.' }
  return { messages: (data as unknown as DatingMessage[]) || [], error: null }
}

export async function sendDatingMessage(matchId: string, body: string): Promise<string | null> {
  const { error } = await supabase.from('dating_messages').insert({ match_id: matchId, body })
  return error ? 'Could not send your message. Please try again.' : null
}
