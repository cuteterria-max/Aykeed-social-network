import { useState, useEffect } from 'react'
import { AuthProvider, useAuth } from './lib/auth'
import { supabase, type Conversation, type Community } from './lib/supabase'
import { BottomNav, useToast } from './components/shared'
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

function AppInner() {
  const { sessionLoaded, userId, profile, refreshProfile } = useAuth()
  const [screen, setScreen] = useState<Screen>('home')
  const [authView, setAuthView] = useState<AuthView>('login')
  const [verificationEmail, setVerificationEmail] = useState('')
  const [activeChat, setActiveChat] = useState<Conversation | null>(null)
  const [activeCommunity, setActiveCommunity] = useState<Community | null>(null)
  const [datingOpen, setDatingOpen] = useState(false)
  const [viewingProfileId, setViewingProfileId] = useState<string | null>(null)
  const [activePostId, setActivePostId] = useState<string | null>(null)
  const { show, node } = useToast()
  const { unreadCount, refreshUnread } = useUnreadNotifications(Boolean(userId))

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

  const navigate = (next: Screen) => {
    setScreen(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const openProfile = (id: string) => {
    setViewingProfileId(id)
    navigate('profile')
  }

  const openCommunity = (community: Community) => {
    setActiveCommunity(community)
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
        {screen === 'home' && (
          <HomeScreen
            profile={profile}
            myId={userId}
            unreadCount={unreadCount}
            navigate={(next) => navigate(next)}
            onOpenProfile={openProfile}
            onRefreshProfile={refreshProfile}
         onOpenPost={(postId) => {
                setActivePostId(postId)
                setScreen('post-detail')
              }}
   
          />
        )}
        {screen === 'post-detail' && activePostId && (
    <PostDetailScreen
      postId={activePostId}
      myId={userId ?? ''}
      onBack={() => setScreen('home')}
      onOpenProfile={(targetUserId) => openProfile(targetUserId)}
    />
  )}

        {screen === 'explore' && !datingOpen && (
          <ExploreScreen
            myId={userId}
            myProfile={profile}
            onOpenProfile={openProfile}
            onOpenCommunity={openCommunity}
            onOpenDating={() => { setDatingOpen(true); window.scrollTo({ top: 0 }) }}
          />
        )}
        {screen === 'explore' && datingOpen && (
          <DatingScreen myId={userId} onBack={() => { setDatingOpen(false); window.scrollTo({ top: 0 }) }} />
        )}
        {screen === 'communities' && (
          <CommunitiesScreen myId={userId} onOpenCommunity={openCommunity} />
        )}
        {screen === 'community-detail' && activeCommunity && (
          <CommunityDetailScreen
            community={activeCommunity}
            myId={userId}
            onBack={() => navigate('communities')}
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
            onBack={() => navigate('home')}
            onOpenProfile={openProfile}
            onOpenPost={() => navigate('home')}
            refreshUnread={refreshUnread}
          />
        )}
        {screen === 'profile' && viewingProfileId && (
          <ProfileScreen
            profileId={viewingProfileId}
            myProfile={profile}
            myId={userId}
            onBack={() => navigate('home')}
            onOpenSettings={() => navigate('settings')}
            onOpenProfile={openProfile}
            navigate={(next) => navigate(next)}
          />
        )}
        {screen === 'settings' && (
          <SettingsScreen
            profile={profile}
            myId={userId}
            onBack={() => navigate('home')}
            onLogout={logout}
            onProfileSaved={refreshProfile}
            showError={show}
          />
        )}
        {['home', 'explore', 'communities', 'messages', 'create'].includes(screen) && (
          <BottomNav active={screen} navigate={(next) => navigate(next)} />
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
