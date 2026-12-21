import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://yjlnwspnalcztxvfvoke.supabase.co'
const supabaseAnonKey = 'sb_publishable_Hcv30FZaXgAGp6AtgKA1jg_9CMx6bNp'

export const supabase = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
  },
})

export type Profile = {
  id: string
  email: string | null
  full_name: string
  username: string
  bio: string
  avatar_url: string
  cover_url: string
  city: string
  country: string
  visibility: 'public' | 'private'
  location_sharing: 'off' | 'city'
  notification_prefs: {
    likes: boolean
    comments: boolean
    follows: boolean
    messages: boolean
    communities: boolean
  }
  created_at: string
}

export type PostMedia = {
  id: string
  post_id: string
  url: string
  media_type: 'image' | 'video'
  position: number
}

export type Post = {
  id: string
  user_id: string
  caption: string
  city: string
  country: string
  audience: 'local' | 'worldwide'
  share_location: boolean
  created_at: string
  updated_at: string
  is_deleted: boolean
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url' | 'city' | 'country' | 'visibility'> | null
  post_media: PostMedia[]
  like_count: number
  comment_count: number
  liked_by_me: boolean
}

export type Story = {
  id: string
  user_id: string
  media_url: string
  media_type: 'image' | 'video'
  caption: string
  background: string
  expires_at: string
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type Community = {
  id: string
  name: string
  description: string
  image_url: string
  cover_url: string
  category: string
  location: string
  visibility: 'public' | 'private'
  owner_id: string
  created_at: string
  member_count: number
  joined_by_me: boolean
}

export type CommunityMember = {
  community_id: string
  user_id: string
  role: 'owner' | 'admin' | 'member'
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type JoinRequest = {
  community_id: string
  user_id: string
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type Conversation = {
  id: string
  member_a: string
  member_b: string
  created_at: string
  last_message_at: string | null
  last_message_body: string | null
  unread_count: number
  other: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type Message = {
  id: string
  conversation_id: string
  sender_id: string
  body: string
  image_url: string
  is_deleted: boolean
  created_at: string
}

export type Notification = {
  id: string
  user_id: string
  type: 'like' | 'comment' | 'reply' | 'follow' | 'message' | 'community' | 'dating_like' | 'dating_message' | 'dating_match'
  actor_id: string | null
  post_id: string | null
  comment_id: string | null
  conversation_id: string | null
  is_read: boolean
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type Comment = {
  id: string
  post_id: string
  user_id: string
  parent_id: string | null
  body: string
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
}

export type CommunityPost = {
  id: string
  community_id: string
  user_id: string
  body: string
  image_url: string
  created_at: string
  profiles: Pick<Profile, 'id' | 'username' | 'full_name' | 'avatar_url'> | null
  comment_count: number
}
