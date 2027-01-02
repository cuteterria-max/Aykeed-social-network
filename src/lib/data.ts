import { useState, useEffect, useCallback } from 'react'
import type { Post, Comment, Profile, Community } from './supabase'
import { supabase } from './supabase'
export const PROFILE_COLUMNS = 'id, full_name, username, bio, avatar_url, cover_url, city, country, visibility, location_sharing, notification_prefs, created_at'

export function timeAgo(iso: string): string {
  const seconds = Math.floor((Date.now() - new Date(iso).getTime()) / 1000)
  if (seconds < 60) return 'now'
  const minutes = Math.floor(seconds / 60)
  if (minutes < 60) return `${minutes}m`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}h`
  const days = Math.floor(hours / 24)
  if (days < 7) return `${days}d`
  return new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
}
export async function shrinkImage(file: File): Promise<File> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) return file
  try {
    const bitmap = await createImageBitmap(file)
    const scale = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.round(bitmap.width * scale)
    canvas.height = Math.round(bitmap.height * scale)
    const context = canvas.getContext('2d')!
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, 'image/jpeg', 0.8))
    if (!blob || blob.size >= file.size) return file
    return new File([blob], file.name.replace(/\.\w+$/, '') + '.jpg', { type: 'image/jpeg' })
  } catch {
    return file
  }
}
export async function uploadToMediaBucket(
  userId: string,
  file: File,
): Promise<{ url: string; error: string | null }> {
   file = await shrinkImage(file)
  const ext = file.name.split('.').pop() || 'jpg'
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`
  const { error } = await supabase.storage.from('media').upload(path, file, {
    cacheControl: '3600',
    upsert: false,
  })
  if (error) return { url: '', error: error.message }
  const { data } = supabase.storage.from('media').getPublicUrl(path)
  return { url: data.publicUrl, error: null }
}

export type PostWithRelations = Post & {
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city' | 'country' | 'visibility'>
}

export async function fetchPosts(options: {
  scope: 'worldwide' | 'local'
  userId?: string
  limit?: number
  before?: string
  city?: string
  country?: string
}): Promise<{ posts: Post[]; error: string | null }> {
  const { scope, userId, limit = 10, before, city, country } = options
  let query = supabase
    .from('posts')
    .select(
      `*, profiles!posts_user_id_fkey (id, username, full_name, avatar_url, city, country, visibility),
       post_media (id, post_id, url, media_type, position)`,
    )
    .eq('is_deleted', false)
    .order('created_at', { ascending: false })
    .limit(limit)

  if (before) query = query.lt('created_at', before)
  if (userId) {
    query = query.eq('user_id', userId)
  } else if (scope === 'local') {
    // Local feed: public posts from the viewer's city only, from members who
    // opted into location-based discovery, and from public accounts.
    if (city) query =query.ilike('city', city.trim())
    else query = query.eq('city', '___no-city-set___')
    query = query.in('audience', ['local', 'both'])
    query = query.eq('share_location', true)
    query = query.eq('profiles.visibility', 'public')
  } else {
    // Worldwide feed: everything public regardless of where it was posted.
    query = query.in('audience', ['worldwide', 'both'])
    query = query.eq('profiles.visibility', 'public')
  }

  const { data, error } = await query
  if (error) return { posts: [], error: error.message }
  return { posts: (data as unknown as PostWithRelations[]) || [], error: null }
}

export async function hydratePosts(posts: Post[], myId: string): Promise<Post[]> {
  if (posts.length === 0) return posts;

  const ids = posts.map((p) => p.id);

  const [likesRes, commentsRes, myLikesRes] = await Promise.all([
    supabase.from('likes').select('post_id').in('post_id', ids),
    supabase.from('comments').select('post_id').in('post_id', ids),
    supabase.from('likes').select('post_id').in('post_id', ids).eq('user_id', myId),
  ]);

  if (likesRes.error) throw likesRes.error;
  if (commentsRes.error) throw commentsRes.error;
  if (myLikesRes.error) throw myLikesRes.error;

  const likeCounts = new Map<string, number>();

  for (const row of likesRes.data ?? []) {
    likeCounts.set(row.post_id, (likeCounts.get(row.post_id) ?? 0) + 1);
  }

  const commentCounts = new Map<string, number>();

  for (const row of commentsRes.data ?? []) {
    commentCounts.set(row.post_id, (commentCounts.get(row.post_id) ?? 0) + 1);
  }

  const likedSet = new Set((myLikesRes.data ?? []).map((r) => r.post_id));

  return posts.map((p) => ({
    ...p,
    like_count: likeCounts.get(p.id) ?? 0,
    comment_count: commentCounts.get(p.id) ?? 0,
    liked_by_me: likedSet.has(p.id),
  }));
}

export async function fetchComments(postId: string): Promise<{ comments: Comment[]; error: string | null }> {
  const { data, error } = await supabase
    .from('comments')
    .select('*, profiles!comments_user_id_fkey (id, username, full_name, avatar_url)')
    .eq('post_id', postId)
        .order('created_at', { ascending: false })
  if (error) return { comments: [], error: error.message }
  return { comments: (data as unknown as Comment[]) || [], error: null }
}

export async function fetchMyProfile(userId: string): Promise<{ profile: Profile | null; error: string | null }> {
  const { data, error } = await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', userId).maybeSingle()
  if (error) return { profile: null, error: error.message }
  if (!data) return { profile: null, error: null }
  const { data: auth } = await supabase.auth.getUser()
  return { profile: { ...(data as any), email: auth.user?.email ?? null } as Profile, error: null }
}

export async function fetchProfileByUsername(username: string): Promise<{ profile: Profile | null; error: string | null }> {
  const { data, error } = await supabase
    .from('profiles')
    .select(PROFILE_COLUMNS)
    .eq('username', username.replace(/^@/, '').toLowerCase())
    .maybeSingle()
  if (error) return { profile: null, error: error.message }
  return { profile: data as Profile | null, error: null }
}

export async function fetchCommunities(): Promise<{ communities: Community[]; error: string | null }> {
  const [{ data: communities }, { data: memberships }, { data: myMemberships }] = await Promise.all([
    supabase.from('communities').select('*').order('created_at', { ascending: false }),
    supabase.rpc('get_member_counts'),
    supabase.from('community_members').select('community_id').eq('user_id', (await supabase.auth.getUser()).data.user?.id || ''),
  ])
  if (communities === null) return { communities: [], error: 'Failed to load communities' }
  const countMap = new Map<string, number>()
    for (const row of (memberships || []) as { community_id: string; total: number }[]) countMap.set(row.community_id, Number(row.total))
  const joinedSet = new Set((myMemberships || []).map((m) => m.community_id))
  const list = (communities as Community[]).map((c) => ({
    ...c,
    member_count: countMap.get(c.id) || 0,
    joined_by_me: joinedSet.has(c.id),
  }))
  return { communities: list, error: null }
}

export function useAsync<T>(fn: () => Promise<T>, deps: unknown[]) {  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)
  const callback = useCallback(fn, deps)

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    setError(null)
    callback()
      .then((result) => {
        if (!cancelled) setData(result)
      })
      .catch((err) => {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Something went wrong')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [callback, reloadKey])

  return { data, loading, error, reload: () => setReloadKey((k) => k + 1) }
}

export async function toggleLike(
  postId: string,
  liked: boolean
): Promise<{ error: string | null }> {
  try {
    // Get the currently authenticated Supabase user
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError) {
      return { error: authError.message };
    }

    if (!user) {
      return { error: 'Not signed in' };
    }

    // If already liked, remove the like
    if (liked) {
      const { error } = await supabase
        .from('likes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', user.id);

      if (error) {
        return { error: error.message };
      }

      return { error: null };
    }

    // Otherwise, add a like
    const { error } = await supabase
      .from('likes')
      .insert({
        post_id: postId,
        user_id: user.id,
      });

    // Ignore duplicate likes
    if (error && error.code !== '23505') {
      return { error: error.message };
    }

    return { error: null };

  } catch (err) {
    return {
      error: err instanceof Error ? err.message : 'Something went wrong',
    };
  }
}