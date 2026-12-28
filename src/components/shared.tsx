import { Component, useState, useEffect, type ReactNode } from 'react'
import type { IconName } from '../lib/icons'
import { Icon } from '../lib/icons'
import type { Profile } from '../lib/supabase'

export type { IconName }
export { Icon }

export function Avatar({ src, name = '', size = 44, online = false }: { src?: string; name?: string; size?: number; online?: boolean }) {
  const initial = name.trim().charAt(0).toUpperCase() || 'A'
  return (
    <span className="avatar-wrap" style={{ width: size, height: size }}>
      {src ? (
        <img className="avatar" src={src} alt="" />
      ) : (
        <span className="avatar avatar-fallback" style={{ fontSize: size * 0.38 }}>{initial}</span>
      )}
      {online && <span className="online-dot" />}
    </span>
  )
}

export function BrandHeader({ profile, onProfile, onNotifications, unreadCount }: { profile: Profile | null; onProfile: () => void; onNotifications: () => void; unreadCount: number }) {
  return (
    <header className="brand-header">
      <button className="avatar-button" onClick={onProfile} aria-label="Open profile"><Avatar src={profile?.avatar_url} name={profile?.full_name} size={38} /></button>
      <div className="wordmark"><span className="brand-mark">N</span><span>NEIGBOR</span></div>
      <button className="icon-button" onClick={onNotifications} aria-label="Notifications">
        <Icon name="bell" size={23} />
        {unreadCount > 0 && <span className="notification-dot" />}
      </button>
    </header>
  )
}

export function PageHeader({ title, subtitle, onBack, action }: { title: string; subtitle?: string; onBack?: () => void; action?: ReactNode }) {
  return (
    <header className="page-header">
      {onBack ? <button className="icon-button" onClick={onBack} aria-label="Go back"><Icon name="back" /></button> : <div className="wordmark mini"><span className="brand-mark">N</span></div>}
      <div className="page-heading"><h1>{title}</h1>{subtitle && <p>{subtitle}</p>}</div>
      <div className="header-action">{action}</div>
    </header>
  )
}

export function LoadingBlock({ label = 'Loading…' }: { label?: string }) {
  return <div className="state-block"><span className="spinner" />{label}</div>
}

export function ErrorBlock({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="state-block error">
      <p>{message}</p>
      {onRetry && <button onClick={onRetry}>Try again</button>}
    </div>
  )
}

export function EmptyBlock({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="state-block">
      <p className="empty-title">{title}</p>
      {hint && <p className="empty-hint">{hint}</p>}
    </div>
  )
}

export function ActionModal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const viewport = window.visualViewport
    if (!viewport) return
    const update = () => {
      document.documentElement.style.setProperty('--aykeed-vvh', `${viewport.height}px`)
    }
    update()
    viewport.addEventListener('resize', update)
    viewport.addEventListener('scroll', update)
    return () => {
      viewport.removeEventListener('resize', update)
      viewport.removeEventListener('scroll', update)
      document.documentElement.style.removeProperty('--aykeed-vvh')
    }
  }, [])

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(event) => event.stopPropagation()}>
        <div className="modal-head"><strong>{title}</strong><button onClick={onClose} aria-label="Close">✕</button></div>
        {children}
      </div>
    </div>
  )
}

export function BottomNav({ active, navigate }: { active: Screen; navigate: (screen: Screen) => void }) {
  const items: { screen: Screen; label: string; icon: IconName }[] = [
    { screen: 'home', label: 'Home', icon: 'home' },
    { screen: 'explore', label: 'Explore', icon: 'search' },
    { screen: 'communities', label: 'Communities', icon: 'users' },
    { screen: 'messages', label: 'Messages', icon: 'message' },
  ]
  return (
    <nav className="bottom-nav">
      {items.map((item) => <button className={active === item.screen ? 'active' : ''} key={item.screen} onClick={() => navigate(item.screen)}><Icon name={item.icon} size={23} filled={active === item.screen && item.screen === 'home'} /><span>{item.label}</span></button>)}
      <button className={active === 'create' ? 'create-nav active' : 'create-nav'} onClick={() => navigate('create')} aria-label="Create post"><span className="create-circle"><Icon name="plus" size={27} /></span><span>Create</span></button>
    </nav>
  )
}

export function useToast() {
  const [toast, setToast] = useState<{ message: string; kind: 'error' | 'success' } | null>(null)
  const show = (message: string, kind: 'error' | 'success' = 'error') => {
    setToast({ message, kind })
    window.setTimeout(() => setToast(null), 3800)
  }
  const node = toast ? <div className={`toast ${toast.kind}`}>{toast.message}</div> : null
  return { show, node }
}

export class ScreenErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }

  static getDerivedStateFromError(error: Error) {
    return { error }
  }

  componentDidCatch(error: Error, info: { componentStack?: string | null }) {
    console.error('Screen crashed:', error, info.componentStack)
  }

  render() {
    if (this.state.error) {
      return (
        <div className="state-block error" style={{ margin: '40px 16px' }}>
          <p style={{ fontWeight: 700 }}>This screen hit an error.</p>
          <p style={{ fontSize: 12, wordBreak: 'break-word', color: '#f87171' }}>
            {this.state.error.message}
          </p>
          <button onClick={() => { this.setState({ error: null }) }}>Try again</button>
        </div>
      )
    }
    return this.props.children
  }
}

export type Screen =
  | 'home'
  | 'explore'
  | 'communities'
  | 'messages'
  | 'create'
  | 'notifications'
  | 'profile'
  | 'settings'
  | 'chat'
  | 'community-detail'
  | 'post-detail'
