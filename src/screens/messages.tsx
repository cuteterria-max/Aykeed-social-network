import { useIsOnline, OnlineDot } from '../lib/presence'
import { useState, useEffect, useRef } from 'react'
import { Icon } from '../lib/icons'
import { supabase, type Conversation, type Message, type Profile } from '../lib/supabase'
import { timeAgo, formatTime, shrinkImage } from '../lib/data'

const signedUrls = new Map<string, { url: string; expires: number }>()

async function signedUrl(path: string) {
  const saved = signedUrls.get(path)
  if (saved && saved.expires > Date.now()) return saved.url
  const { data } = await supabase.storage.from('chat-media').createSignedUrl(path, 3600)
  if (data?.signedUrl) signedUrls.set(path, { url: data.signedUrl, expires: Date.now() + 50 * 60 * 1000 })
  return data?.signedUrl || ''
}
import { PageHeader, Avatar, LoadingBlock, ErrorBlock, EmptyBlock, ActionModal, useToast } from '../components/shared'
export function MessagesScreen({ myId, onOpenChat, onRefreshUnread }: {
  myId: string
  onOpenChat: (conversation: Conversation) => void
  onRefreshUnread: () => void
}) {
  const [conversations, setConversations] = useState<Conversation[] | null>(null)
  const [error, setError] = useState('')
  const [newChatOpen, setNewChatOpen] = useState(false)
  const [filter, setFilter] = useState<'all' | 'unread' | 'requests'>('all')
  const { show, node } = useToast()

  const load = async () => {
    setError('')
    const { data: convos, error } = await supabase
      .from('conversations')
      .select('*')
      .or(`member_a.eq.${myId},member_b.eq.${myId}`)
      .order('created_at', { ascending: false })
    if (error) {
      setError(error.message)
      setConversations([])
      return
    }
    const list = convos as Conversation[]
    if (list.length === 0) {
      setConversations([])
      return
    }
    const otherIds = list.map((c) => (c.member_a === myId ? c.member_b : c.member_a))
    const { data: others } = await supabase
      .from('profiles')
      .select('id, username, full_name, avatar_url')
      .in('id', otherIds)
    const profileMap = new Map((others || []).map((p) => [p.id, p]))
    const reads = await supabase.from('conversation_reads').select('conversation_id, last_read_at').eq('user_id', myId)
    const readMap = new Map((reads.data || []).map((r) => [r.conversation_id, r.last_read_at]))
    const conversationIds = list.map((c) => c.id)
    const { data: recentMessages } = await supabase
      .from('messages')
      .select('conversation_id, body, created_at, sender_id, is_deleted')
      .in('conversation_id', conversationIds)
      .order('created_at', { ascending: false })
      .limit(500)
    const lastByConversation = new Map<string, { body: string; created_at: string; sender_id: string; is_deleted: boolean }>()
    const unreadByConversation = new Map<string, number>()
    for (const message of recentMessages || []) {
      if (!lastByConversation.has(message.conversation_id)) {
        lastByConversation.set(message.conversation_id, message)
      }
      const lastRead = readMap.get(message.conversation_id)
      if (message.sender_id !== myId && (!lastRead || new Date(message.created_at) > new Date(lastRead))) {
        unreadByConversation.set(message.conversation_id, (unreadByConversation.get(message.conversation_id) || 0) + 1)
      }
    }
   const { data: follows } = await supabase.from('follows').select('following_id').eq('follower_id', myId)
const followingIds = new Set((follows || []).map((f) => f.following_id))
const sentByMe = new Set((recentMessages || []).filter((m) => m.sender_id === myId).map((m) => m.conversation_id))
    setConversations(
      list.map((conversation) => ({
        ...conversation,
        other: profileMap.get(conversation.member_a === myId ? conversation.member_b : conversation.member_a) || null,
        last_message_body: lastByConversation.get(conversation.id)?.body || null,
        last_message_at: lastByConversation.get(conversation.id)?.created_at || null,
        unread_count: unreadByConversation.get(conversation.id) || 0,
        is_request: lastByConversation.has(conversation.id) && !sentByMe.has(conversation.id) && !followingIds.has(conversation.member_a === myId ? conversation.member_b : conversation.member_a),
      })),
    )
  }

  useEffect(() => { load() }, [myId])

  useEffect(() => {
    const channel = supabase
      .channel('messages-screen')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        load()
        onRefreshUnread()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [myId])

 const requests = (conversations || []).filter((c) => (c as any).is_request)
const visible = filter === 'requests' ? requests : (conversations || []).filter((c) => !(c as any).is_request && (filter === 'unread' ? c.unread_count > 0 : true))

  return (
    <>
      {node}
      <PageHeader title="Messages" subtitle={`${conversations?.length || 0} conversations`} action={<button className="icon-button blue" onClick={() => setNewChatOpen(true)} aria-label="New message"><Icon name="plus" /></button>} />
      <main className="screen-content">
        <div className="message-filters">
          <button className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>All</button>
          <button className={filter === 'unread' ? 'active' : ''} onClick={() => setFilter('unread')}>Unread</button>
          <button className={filter === 'requests' ? 'active' : ''} onClick={() => setFilter('requests')}>Requests ({requests.length})</button>
        </div>
        {error && <ErrorBlock message={error} onRetry={load} />}
        {conversations === null && !error && <LoadingBlock label="Loading conversations…" />}
        {conversations !== null && visible.length === 0 && !error && (
          <EmptyBlock title="No conversations yet" hint="Start one with the + button." />
        )}
        <section className="conversation-list">
          {visible.map((conversation) => (
            <button className="conversation" key={conversation.id} onClick={() => onOpenChat(conversation)}>
              <Avatar src={conversation.other?.avatar_url} name={conversation.other?.full_name} size={52} />
              <span className="conversation-copy">
                <strong>{conversation.other?.full_name || 'Member'}<OnlineDot id={conversation.other?.id} /></strong>
                <small className={conversation.unread_count ? 'unread-copy' : ''}>{conversation.last_message_body || 'Say hello'}</small>
              </span>
              <span className="conversation-meta">
                <small>{conversation.last_message_at ? timeAgo(conversation.last_message_at) : ''}</small>
                {conversation.unread_count > 0 && <b>{conversation.unread_count}</b>}
              </span>
            </button>
          ))}
        </section>
      </main>
      {newChatOpen && <NewConversationModal myId={myId} onClose={() => setNewChatOpen(false)} onStarted={() => { setNewChatOpen(false); load() }} showError={show} />}
    </>
  )
}

function NewConversationModal({ myId, onClose, onStarted, showError }: { myId: string; onClose: () => void; onStarted: () => void; showError: (message: string) => void }) {
  const [query, setQuery] = useState('')
  const [people, setPeople] = useState<Profile[] | null>(null)

  useEffect(() => {
    if (!query.trim()) {
      setPeople(null)
      return
    }
    const timer = window.setTimeout(async () => {
      const { data } = await supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .or(`username.ilike.%${query}%,full_name.ilike.%${query}%`)
        .neq('id', myId)
        .limit(10)
      setPeople((data as unknown as Profile[]) || [])
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query, myId])

  const start = async (otherId: string) => {
    const [a, b] = [myId, otherId].sort()
    const { data: existing } = await supabase
      .from('conversations')
      .select('*')
      .eq('member_a', a)
      .eq('member_b', b)
      .maybeSingle()
    if (existing) {
      onStarted()
      // parent navigates using this conversation
      window.dispatchEvent(new CustomEvent('aykeed:open-chat', { detail: existing }))
      return
    }
    const { data: created, error } = await supabase
      .from('conversations')
      .insert({ member_a: a, member_b: b })
      .select()
      .single()
    if (error || !created) {
      showError(error?.message || 'Could not start the conversation')
      return
    }
    onStarted()
    window.dispatchEvent(new CustomEvent('aykeed:open-chat', { detail: created }))
  }

  return (
    <ActionModal title="New message" onClose={onClose}>
      <label className="search-box modal-search">
        <Icon name="search" size={20} />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search members" autoFocus />
      </label>
      {people === null && <EmptyBlock title="Find someone" hint="Search by name or username." />}
      {people !== null && people.length === 0 && <EmptyBlock title="No members found" />}
      {people?.map((person) => (
        <button className="conversation" key={person.id} onClick={() => start(person.id)}>
          <Avatar src={person.avatar_url} name={person.full_name} size={44} />
          <span className="conversation-copy"><strong>{person.full_name}</strong><small>@{person.username}</small></span>
          <Icon name="chevron" size={18} />
        </button>
      ))}
    </ActionModal>
  )
}

export function ChatScreen({ conversation, myId, onBack, onRefreshUnread }: {
  conversation: Conversation
  myId: string
  onBack: () => void
  onRefreshUnread: () => void
}) {
  const [messages, setMessages] = useState<Message[] | null>(null)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [other, setOther] = useState<Profile | null>(null)
  const isOnline = useIsOnline(other?.id)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const bottom = useRef<HTMLDivElement | null>(null)

  const loadMessages = async () => {
    const [messagesRes, otherRes] = await Promise.all([
      supabase
        .from('messages')
        .select('*')
        .eq('conversation_id', conversation.id)
        .order('created_at', { ascending: true })
        .limit(200),
      supabase
        .from('profiles')
        .select('id, username, full_name, avatar_url')
        .eq('id', conversation.member_a === myId ? conversation.member_b : conversation.member_a)
        .maybeSingle(),
    ])
    if (messagesRes.error) {
      setError(messagesRes.error.message)
      setMessages([])
    } else {
      const rows = (messagesRes.data as unknown as Message[]) || []
const signed = await Promise.all(rows.map(async (m) => {
  if (!m.image_url || m.image_url.startsWith('http')) return m
  const { data } = await supabase.storage.from('chat-media').createSignedUrl(m.image_url, 3600)
   return { ...m, image_url: await signedUrl(m.image_url) }
}))
setMessages(signed)
    }
    setOther((otherRes.data as unknown as Profile) || null)
  }

  useEffect(() => {
    loadMessages()
    const channel = supabase
      .channel(`chat-${conversation.id}`)
      .on('postgres_changes', {
        event: '*',
        schema: 'public',
        table: 'messages',
        filter: `conversation_id=eq.${conversation.id}`,
      }, () => {
        loadMessages()
      })
      .subscribe()
    return () => { supabase.removeChannel(channel) }
  }, [conversation.id])

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  const markRead = async () => {
    await supabase
      .from('conversation_reads')
      .upsert({ conversation_id: conversation.id, user_id: myId, last_read_at: new Date().toISOString() })
    onRefreshUnread()
  }

  useEffect(() => { markRead() }, [conversation.id, messages?.length])

  const send = async (event?: React.FormEvent) => {
    event?.preventDefault()
    if (!draft.trim() && !imageFile) return
    setSending(true)
    let imageUrl = ''
   if (imageFile) {
    const photo = await shrinkImage(imageFile)
  const ext = photo.name.split('.').pop() || 'jpg'
  const path = `${conversation.id}/${crypto.randomUUID()}.${ext}`
  const { error: uploadError } = await supabase.storage.from('chat-media').upload(path, photo)
  if (uploadError) {
    setSending(false)
    setError(uploadError.message)
    return
  }
  imageUrl = path
}
    const { error } = await supabase
      .from('messages')
      .insert({ conversation_id: conversation.id, body: draft.trim(), image_url: imageUrl })
    setSending(false)
    if (error) {
      setError(error.message.includes('row-level security') ? "You can't send messages in this chat." : error.message)
      return
    }
    setDraft('')
    setImageFile(null)
    loadMessages()
  }

  const deleteMessage = async (message: Message) => {
    await supabase.from('messages').update({ is_deleted: true }).eq('id', message.id)
    setMessages((list) => (list || []).map((m) => (m.id === message.id ? { ...m, is_deleted: true } : m)))
  }

  return (
    <div className="chat-layout">
      <PageHeader
        title={other?.full_name || 'Chat'}
        subtitle={isOnline ? '🟢 Active now' : 'Offline'}
        onBack={onBack}
        action={<button style={{ background: 'none', border: 0, padding: 0 }} onClick={() => other && window.dispatchEvent(new CustomEvent('aykeed:open-profile', { detail: other.id }))}><Avatar src={other?.avatar_url} name={other?.full_name} size={38} /></button>}
      />
      <main className="chat-thread">
        {error && <ErrorBlock message={error} onRetry={loadMessages} />}
        {messages === null && !error && <LoadingBlock label="Loading messages…" />}
        {messages !== null && messages.length === 0 && !error && <EmptyBlock title="No messages yet" hint="Send the first message." />}
        {messages?.map((message) => (
          <div className={`message ${message.sender_id === myId ? 'sent' : 'received'}`} key={message.id}>
            {message.is_deleted ? (
              <em>Message deleted</em>
            ) : (
              <>
                {message.image_url && <img className="message-image" src={message.image_url} alt="" />}
                {message.body && <span>{message.body}</span>}
              </>
            )}
           <small>{formatTime(message.created_at)}{message.sender_id === myId && !message.is_deleted && ' ✓'}</small>
            {message.sender_id === myId && !message.is_deleted && (
              <button className="message-delete" onClick={() => deleteMessage(message)} aria-label="Delete message"><Icon name="trash" size={13} /></button>
            )}
          </div>
        ))}
        <div ref={bottom} />
      </main>
      {messages && messages.length > 0 && messages.every((m) => m.sender_id !== myId) && (
  <button type="button" style={{ background: 'none', border: 0, color: '#f87171', padding: 10 }}
    onClick={async () => {
      if (!window.confirm('Delete this chat for both of you?')) return
      const { error } = await supabase.rpc('delete_message_request', { p_id: conversation.id })
      if (error) setError(error.message)
      else onBack()
    }}>
    Delete request
  </button>
)}
      <form className="chat-composer" onSubmit={send}>
        <label className="chat-attach">
          <input type="file" accept="image/*" hidden onChange={(event) => setImageFile(event.target.files?.[0] || null)} />
          <Icon name="plus" />
        </label>
        {imageFile && <span className="attachment-name">{imageFile.name}</span>}
        <input value={draft} onChange={(event) => setDraft(event.target.value)} placeholder={`Message ${other?.full_name?.split(' ')[0] || ''}...`} />
        <button className="send-button" type="submit" disabled={sending || (!draft.trim() && !imageFile)}><Icon name="send" size={18} /></button>
      </form>
    </div>
  )
}
