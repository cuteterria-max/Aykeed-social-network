import { usePresence } from './lib/presence'
import { useState, useEffect, useRef } from 'react'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase, type Conversation, type Community, type Notification } from './lib/supabase'
import { BottomNav, useToast, ScreenErrorBoundary } from './components/shared'
import { LoginScreen, CreateAccountScreen, ForgotPasswordScreen, VerifyEmailScreen, type AuthView } from './screens/auth'
import { HomeScreen } from './screens/home'
import { ExploreScreen } from './screens/explore'
import { CommunitiesScreen, CommunityDetailScreen } from './screens/communities'
import { MessagesScreen, ChatScreen } from './screens/messages'
import { NotificationsScreen, useUnreadNotifications } from './screens/notifications'
import { ProfileScreen } from './screens/profile'
import { SettingsScreen } from './screens/settings'
import { CreateScreen } from './screens/create'
import { DatingScreen } from './screens/dating'
import { LoadingBlock } from './components/shared'
import { PostDetailScreen } from './screens/post-detail'
type Screen =
  | 'home' | 'explore' | 'communities' | 'messages' | 'create'
  | 'notifications' | 'profile' | 'settings' | 'chat' | 'community-detail' | 'post-detail'
let isHandlingPopState = false

function AppInner() {
  const { sessionLoaded, userId, profile, refreshProfile } = useAuth()
  usePresence(userId)
  const [screen, setScreen] = useState<Screen>('home')
  const [authView, setAuthView] = useState<AuthView>('login')
  const [verificationEmail, setVerificationEmail] = useState('')
  const [activeCommunity, setActiveCommunity] = useState<Community | null>(() => {
try {
const saved = localStorage.getItem('activeCommunity')
return saved ? (JSON.parse(saved) as Community) : null
} catch {
return null
}
})
  const [datingOpen, setDatingOpen] = useState<boolean>(() => {
return localStorage.getItem('datingOpen') === '1'
})
  const [pendingDatingNotification, setPendingDatingNotification] = useState<Notification | null>(null)
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null)
  const [activePostId, setActivePostId] = useState<string | null>(null)
  const [activeChat, setActiveChat] = useState<Conversation | null>(null)
  const didHydrateChat = useRef(false)
  const { show, node } = useToast()
  const { unreadCount, refreshUnread } = useUnreadNotifications(Boolean(userId))
  useEffect(() => {
if (!didHydrateChat.current) return
if (activeChat) {
localStorage.setItem('activeChat', JSON.stringify(activeChat))
} else if (screen !== 'chat') {
localStorage.removeItem('activeChat')
}
}, [activeChat, screen])
  // Sync navigation state with URL so refresh & Back button work

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const urlScreen = params.get('screen') as Screen | null
    const urlProfile = params.get('profile')
    const urlPost = params.get('post')
    const urlDating = params.get('dating')
    if (urlScreen) setScreen(urlScreen)
    const savedChat = localStorage.getItem('activeChat');
if (savedChat) {
try {
setActiveChat(JSON.parse(savedChat));
} catch {
localStorage.removeItem('activeChat');
}
}
 didHydrateChat.current = true   
    if (urlProfile) setViewingProfileId(urlProfile)
    if (urlPost) setActivePostId(urlPost)
 if (urlDating === '1' || (localStorage.getItem('datingOpen') === '1' && !urlScreen)) {
setDatingOpen(true)
setScreen('explore')
}


    const onPopState = () => {
     isHandlingPopState = true
      const p = new URLSearchParams(window.location.search)
      setScreen((p.get('screen') as Screen) || 'home')
      setViewingProfileId(p.get('profile'))
      setActivePostId(p.get('post'))
      setDatingOpen(p.get('dating') === '1')
    }

    window.addEventListener('popstate', onPopState)
    return () => window.removeEventListener('popstate', onPopState)
  }, [])

  useEffect(() => {
    if (!sessionLoaded) return
   if (isHandlingPopState) {
    isHandlingPopState = false
      return
    }

    const params = new URLSearchParams()
    if (screen !== 'home') params.set('screen', screen)
    if (viewingProfileId) params.set('profile', viewingProfileId)
    if (activePostId) params.set('post', activePostId)
    if (datingOpen) params.set('dating', '1')

    const nextUrl = params.toString()
     ? window.location.pathname + '?' + params.toString()
      : window.location.pathname

    if (window.location.pathname + window.location.search !== nextUrl) {
      window.history.pushState(null, '', nextUrl)
    }
  }, [sessionLoaded, screen, viewingProfileId, activePostId, datingOpen])

  useEffect(() => {
    const openChat = (event: Event) => {
      const conversation = (event as CustomEvent).detail as Conversation
      setActiveChat(conversation)
      setScreen('chat')
    }
    window.addEventListener('aykeed:open-chat', openChat)
    return () => window.removeEventListener('aykeed:open-chat', openChat)
  }, [])

  useEffect(() => {
    if (window.location.search.includes('reset=true')) {
      setAuthView('login')
    }
  }, [])
const homeScroll = useRef(0)

useEffect(() => {
  if (screen === 'home') {
    const timer = setTimeout(() => window.scrollTo(0, homeScroll.current), 50)
    return () => clearTimeout(timer)
  }
  if (screen !== 'post-detail' && screen !== 'profile') homeScroll.current = 0
}, [screen])
  const navigate = (next: Screen) => {
    setScreen(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openProfile = (id: string) => {
    setViewingProfileId(id)
    navigate('profile')
  }
  useEffect(() => {
  const open = (e: Event) => openProfile((e as CustomEvent).detail)
  window.addEventListener('aykeed:open-profile', open)
  return () => window.removeEventListener('aykeed:open-profile', open)
}, [])

  useEffect(() => {
  const open = (e: Event) => {
    setActivePostId((e as CustomEvent).detail)
    setScreen('post-detail')
    window.scrollTo(0, 0)
  }
  window.addEventListener('aykeed:open-post', open)
  return () => window.removeEventListener('aykeed:open-post', open)
}, [])
  const openCommunity = (community: Community) => {
setActiveCommunity(community)
localStorage.setItem('activeCommunity', JSON.stringify(community))
navigate('community-detail')
}

  const logout = async () => {
    await supabase.auth.signOut()
    setActiveChat(null)
    setViewingProfileId(null)
    setScreen('home')
    setAuthView('login')
    window.scrollTo({ top: 0 })
  }

  if (!sessionLoaded) {
    return <div className="app-canvas"><div className="phone-shell"><LoadingBlock label="Loading NEIGBOR…" /></div></div>
  }

  if (!userId) {
    return (
      <div className="app-canvas">
        <div className="phone-shell">
            {node}
          {authView === 'login' && (
            <LoginScreen
              navigateAuth={setAuthView}
              onAuthenticated={() => { navigate('home') }}
              onError={(message) => show(message)}
            />
          )}
          {authView === 'create-account' && (
            <CreateAccountScreen
              navigateAuth={setAuthView}
              onRegistered={(email) => {
                if (email) {
                  setVerificationEmail(email)
                  setAuthView('verify-email')
                } else {
                  navigate('home')
                }
                window.scrollTo({ top: 0 })
              }}
              onError={(message) => show(message)}
            />
          )}
          {authView === 'forgot-password' && <ForgotPasswordScreen navigateAuth={setAuthView} />}
          {authView === 'verify-email' && (
            <VerifyEmailScreen
              email={verificationEmail}
              navigateAuth={setAuthView}
              onResend={async () => {
                if (!verificationEmail) return 'No email to resend to. Please create your account again.'
                const { error } = await supabase.auth.resend({ type: 'signup', email: verificationEmail })
                return error?.message || null
              }}
            />
          )}
        </div>
      </div>
    )
  }

  return (
    <div className="app-canvas">
      <div className="phone-shell">
        {node}
       {['home', 'post-detail', 'profile'].includes(screen) && (
  <div style={{ display: screen === 'home' ? 'contents' : 'none' }}>
    <HomeScreen
      profile={profile}
      myId={userId}
      unreadCount={unreadCount}
      navigate={(next) => navigate(next)}
      onRefreshProfile={refreshProfile}
      onOpenProfile={(id) => {
        if (screen === 'home') homeScroll.current = window.scrollY
        openProfile(id)
      }}
      onOpenPost={(postId) => {
        homeScroll.current = window.scrollY
        setActivePostId(postId)
        setScreen('post-detail')
        window.scrollTo(0, 0)
      }}
    />
  </div>
)}
        {screen === 'post-detail' && activePostId && (
    <PostDetailScreen
      postId={activePostId}
      myId={userId ?? ''}
     onBack={() => window.history.back()}
      onOpenProfile={(targetUserId) => openProfile(targetUserId)}
    />
  )}

        {screen === 'explore' && !datingOpen && (
          <ExploreScreen
           onOpenPost={(id) => { setActivePostId(id); setScreen('post-detail') }}
            myId={userId}
            myProfile={profile}
            onOpenProfile={openProfile}
            onOpenCommunity={openCommunity}
            onOpenDating={() => { localStorage.setItem('datingOpen', '1'); setDatingOpen(true); window.scrollTo({ top: 0 }) }}
          />
        )}
        {screen === 'explore' && datingOpen && (
          <ScreenErrorBoundary>
            <DatingScreen
myId={userId}
onBack={() => {
 localStorage.removeItem('datingOpen')
setDatingOpen(false)
setPendingDatingNotification(null)
window.scrollTo({ top: 0 })
}}
notification={pendingDatingNotification}
/>
          </ScreenErrorBoundary>
        )}
        {screen === 'communities' && (
          <CommunitiesScreen myId={userId} onOpenCommunity={openCommunity} />
        )}
        {screen === 'community-detail' && activeCommunity && (
          <CommunityDetailScreen
            community={activeCommunity}
            myId={userId}
            onBack={() => {
localStorage.removeItem('activeCommunity')
setActiveCommunity(null)
navigate('communities')
}}
            onOpenProfile={openProfile}
          />
        )}
        {screen === 'messages' && (
          <MessagesScreen
            myId={userId}
            onOpenChat={(conversation) => { setActiveChat(conversation); navigate('chat') }}
            onRefreshUnread={refreshUnread}
          />
        )}
        {screen === 'chat' && activeChat && (
          <ChatScreen
            conversation={activeChat}
            myId={userId}
            onBack={() => navigate('messages')}
            onRefreshUnread={refreshUnread}
          />
        )}
        {screen === 'chat' && !activeChat && (
<MessagesScreen
myId={userId}
onOpenChat={(conversation) => {
setActiveChat(conversation);
navigate('chat');
}}
onRefreshUnread={refreshUnread}
/>
)}
        {screen === 'create' && (
          <CreateScreen
            profile={profile}
            myId={userId}
            onBack={() => navigate('home')}
            onPublished={() => { show('Your post is live.', 'success'); navigate('home') }}
          />
        )}
        {screen === 'notifications' && (
          <NotificationsScreen
            myId={userId}
          onBack={() => window.history.back()}
            onOpenProfile={openProfile}
            onOpenPost={() => navigate('home')}
           onOpenDating={(notification) => {
             setPendingDatingNotification(notification)
setDatingOpen(true)
setScreen('explore')
window.history.pushState({}, '', '?screen=explore&dating=1')
window.scrollTo({ top: 0, behavior: 'smooth' })
}}
            refreshUnread={refreshUnread}
          />
        )}
        {screen === 'profile' && viewingProfileId && (
          <ProfileScreen
            profileId={viewingProfileId}
            myProfile={profile}
            myId={userId}
           onBack={() => window.history.back()}
            onOpenSettings={() => navigate('settings')}
            onOpenProfile={openProfile}
            navigate={(next) => navigate(next)}
          />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            profile={profile}
            myId={userId}
          onBack={() => window.history.back()}
            onLogout={logout}
            onProfileSaved={refreshProfile}
            showError={show}
          />
        )}
        {['home', 'explore', 'communities', 'messages', 'create'].includes(screen) && (
          <BottomNav active={screen} navigate={(next) => { localStorage.removeItem('datingOpen'); setDatingOpen(false); navigate(next); }} />
        )}
      </div>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <AppInner />
    </AuthProvider>
  )
}
