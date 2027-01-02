import { useEffect, useSyncExternalStore } from 'react'
import { supabase } from './supabase'

let online = new Set<string>()
const listeners = new Set<() => void>()
const emit = (ids: string[]) => { online = new Set(ids); listeners.forEach((l) => l()) }

export function usePresence(myId?: string | null) {
  useEffect(() => {
    if (!myId) return
    const channel = supabase.channel('online-users', { config: { presence: { key: myId } } })
    channel
      .on('presence', { event: 'sync' }, () => emit(Object.keys(channel.presenceState())))
      .subscribe((status) => { if (status === 'SUBSCRIBED') channel.track({}) })
    const onVisible = () => { if (document.hidden) channel.untrack(); else channel.track({}) }
    document.addEventListener('visibilitychange', onVisible)
    return () => { document.removeEventListener('visibilitychange', onVisible); supabase.removeChannel(channel); emit([]) }
  }, [myId])
}

export function useIsOnline(id?: string | null) {
  return useSyncExternalStore(
    (cb) => { listeners.add(cb); return () => { listeners.delete(cb) } },
    () => Boolean(id && online.has(id)),
  )
}

export function OnlineDot({ id }: { id?: string | null }) {
  return useIsOnline(id) ? <span style={{ display: 'inline-block', width: 9, height: 9, borderRadius: 9, background: '#22c55e', marginLeft: 6 }} /> : null
}