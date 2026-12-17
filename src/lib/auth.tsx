import { createContext, useContext, useEffect, useState, type ReactNode } from 'react'
import { supabase, type Profile } from './supabase'
import { fetchMyProfile } from './data'

type AuthState = {
sessionLoaded: boolean
profileLoaded: boolean
userId: string | null
profile: Profile | null
refreshProfile: () => Promise<void>
signOut: () => Promise<{ error: Error | null }>
}

const AuthContext = createContext<AuthState>({
sessionLoaded: false,
profileLoaded: false,
userId: null,
profile: null,
refreshProfile: async () => {},
signOut: async () => ({ error: null }),
})

export function AuthProvider({ children }: { children: ReactNode }) {
const [sessionLoaded, setSessionLoaded] = useState(false)
const [profileLoaded, setProfileLoaded] = useState(false)
const [userId, setUserId] = useState<string | null>(null)
const [profile, setProfile] = useState<Profile | null>(null)

// Listen for authentication changes and load the initial session.
useEffect(() => {
let active = true
let authEventVersion = 0

const {
  data: { subscription },
} = supabase.auth.onAuthStateChange((_event, session) => {
  authEventVersion += 1

  if (!active) return

  const nextId = session?.user?.id ?? null
  setUserId(nextId)

  if (!nextId) {
    setProfile(null)
    setProfileLoaded(true)
  }
})

const initialVersion = authEventVersion

supabase.auth
  .getSession()
  .then(({ data, error }) => {
    if (!active) return

    // Don't let an older session check overwrite a newer auth event.
    if (!error && authEventVersion === initialVersion) {
      const nextId = data.session?.user?.id ?? null
      setUserId(nextId)
      if (!nextId) {
        setProfile(null)
        setProfileLoaded(true)
      }
    }

    setSessionLoaded(true)
  })
  .catch(() => {
    if (active) {
      setSessionLoaded(true)
      setProfileLoaded(true)
    }
  })

return () => {
  active = false
  subscription.unsubscribe()
}
}, [])

// Load the profile whenever the authenticated user changes.
useEffect(() => {
let active = true

if (!userId) {
  setProfile(null)
  setProfileLoaded(true)
  return
}

setProfile(null)
setProfileLoaded(false)

const loadProfile = async () => {
  try {
    const result = await fetchMyProfile(userId)

    if (active) {
      setProfile(result.profile ?? null)
      setProfileLoaded(true)
    }
  } catch (error) {
    console.error('Could not load profile:', error)

    if (active) {
      setProfile(null)
      setProfileLoaded(true)
    }
  }
}

loadProfile()

return () => {
  active = false
}
}, [userId])

const refreshProfile = async () => {
if (!userId) return

try {
  const result = await fetchMyProfile(userId)
  setProfile(result.profile ?? null)
} catch (error) {
  console.error('Could not refresh profile:', error)
}
}

const signOut = async () => {
try {
const { error } = await supabase.auth.signOut()
if (error) {
return { error }
}
setUserId(null)
setProfile(null)
setProfileLoaded(true)
return { error: null }
} catch (err) {
const error = err instanceof Error ? err : new Error('Failed to sign out')
return { error }
}
}

return (
<AuthContext.Provider
value={{
sessionLoaded,
profileLoaded,
userId,
profile,
refreshProfile,
signOut,
}}
>
{children}
</AuthContext.Provider>
)
}

export function useAuth() {
return useContext(AuthContext)
}