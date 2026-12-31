import { useState, useEffect } from 'react'
import { Icon, type IconName } from '../lib/icons'
import { supabase, type Notification } from '../lib/supabase'
import { timeAgo } from '../lib/data'
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock } from '../components/shared'

const TYPE_ICON: Record<Notification['type'], IconName> = {
  like: 'heart',
  comment: 'comment',
  reply: 'comment',
  follow: 'person',
  message: 'message',
  community: 'users',
  dating_like: 'heart',
  dating_message: 'message',
  dating_match: 'heart',
}

const TYPE_COLOR: Record<Notification['type'], string> = {
  like: 'pink',
  comment: 'blue',
  reply: 'blue',
  follow: 'purple',
  message: 'green',
  community: 'orange',
  dating_like: 'pink',
  dating_message: 'green',
  dating_match: 'pink',
}

export function notificationText(notification: Notification): string {
  switch (notification.type) {
    case 'like': return 'liked your post.'
    case 'comment': return 'commented on your post.'
    case 'reply': return 'replied to your comment.'
    case 'follow': return 'started following you.'
    case 'message': return 'sent you a message.'
    case 'community': return 'added a community update.'
    case 'dating_like': return 'liked your dating profile.'
    case 'dating_message': return 'sent you a dating message.'
    case 'dating_match': return 'matched with you!'
    default: return ''
  }
}

export function useUnreadNotifications(enabled: boolean) {
  const [count, setCount] = useState(0)

  const load = async () => {
    if (!enabled) return
    const { count } = await supabase
      .from('notifications')
      .select('id', { count: 'exact', head: true })
      .eq('user_id', (await supabase.auth.getUser()).data.user?.id ?? '')
      .eq('is_read', false)

    setCount(count ?? 0)
  }

  useEffect(() => {
    load()
    if (!enabled) return
    const channel = supabase
      .channel('notifications-count')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => load())
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [enabled])

  return { unreadCount: count, refreshUnread: load }
}

export function NotificationsScreen({ myId, onBack, onOpenProfile, onOpenPost, onOpenDating, refreshUnread }: {
  myId: string
  onBack: () => void
  onOpenProfile: (userId: string) => void
  onOpenPost: (postId: string) => void
  onOpenDating: (notification: Notification) => void
  refreshUnread: () => Promise<void>
}) {
  const [notifications, setNotifications] = useState<Notification[] | null>(null)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState<'all' | 'mentions'>('all')

  const load = async () => {
    setError('')
    const { data, error } = await supabase
      .from('notifications')
      .select('*, profiles!notifications_actor_id_fkey (id, username, full_name, avatar_url)')
      .eq('user_id', myId)
      .order('created_at', { ascending: false })
      .limit(50)
    if (error) {
      setError(error.message)
      setNotifications([])
      return
    }
   setNotifications((data as unknown as Notification[]) ?? [])
  }

  useEffect(() => { load() }, [myId])

  const markAllRead = async () => {
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('user_id', myId)
      .eq('is_read', false)
    if (error) {
      setError(error.message)
      return
    }
   setNotifications((list) => (list ?? []).map((n) => ({ ...n, is_read: true })))
    await refreshUnread()
  }

  const markRead = async (notification: Notification) => {
    if (notification.is_read) return
    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notification.id)
    if (error) {
      setError(error.message)
      return
    }
  setNotifications((list) => (list ?? []).map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)))
    await refreshUnread()
  }

  const remove = async (notification: Notification) => {
    await supabase.from('notifications').delete().eq('id', notification.id)
   setNotifications((list) => (list ?? []).filter((n) => n.id !== notification.id))
  }

 const visible = (notifications ?? []).filter((n) => (filter === 'mentions' ? ['comment', 'reply'].includes(n.type) : true))

  return (
    <>
      <PageHeader
        title="Notifications"
        subtitle="What's new today"
        onBack={onBack}
        action={<button className="text-button" onClick={markAllRead}>Read all</button>}
      />
      <main className="screen-content">
        <div className="message-filters">
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>
          <button className={filter === 'mentions' ? 'active' : ''} onClick={() => setFilter('mentions')}>Mentions</button>
        </div>
        {error && <ErrorBlock message={error} onRetry={load} />}
        {notifications === null && !error && <LoadingBlock label="Loading notifications…" />}
        {notifications !== null && visible.length === 0 && !error && (
          <EmptyBlock title="No notifications yet" hint="Likes, comments and new followers will show up here." />
        )}
        <div className="day-label">RECENT</div>
        <section className="notification-list">
          {visible.map((notification) => (
         <article
className={notification.is_read ? 'notification' : 'notification unread'}
key={notification.id}
onClick={() => {
markRead(notification)

if (notification.type.startsWith('dating_')) {
onOpenDating(notification)
 } else if (notification.type === 'message' && notification.actor_id) {
  const [a, b] = [myId, notification.actor_id].sort()
  supabase.from('conversations').select('*')
    .eq('member_a', a).eq('member_b', b).maybeSingle()
    .then(({ data }) => {
      if (data) window.dispatchEvent(new CustomEvent('aykeed:open-chat', { detail: data }))
    }) 
} else if (notification.post_id) {

onOpenPost(notification.post_id)
} else if (notification.actor_id) {
onOpenProfile(notification.actor_id)
}
}}
>
              <div className="notification-avatar">
                <Avatar src={notification.profiles?.avatar_url} name={notification.profiles?.full_name} size={50} />
                <span className={TYPE_COLOR[notification.type]}><Icon name={TYPE_ICON[notification.type]} size={13} filled={notification.type === 'like'} /></span>
              </div>
              <p>
                <strong>{notification.profiles?.full_name ?? 'Someone'}</strong> {notificationText(notification)}
                <small>{timeAgo(notification.created_at)}</small>
              </p>
              {!notification.is_read && <i />}
              <button
                className="notification-delete"
                aria-label="Delete notification"
                onClick={(event) => { event.stopPropagation(); remove(notification) }}
              ><Icon name="trash" size={14} /></button>
            </article>
        ))}
        </section>
      </main>
    </>
  )
}
