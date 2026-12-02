import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react'
import { supabase } from '../lib/supabase'
import {
  ensureProfile,
  getProfile,
  updateProfile as updateProfileService,
} from '../services/profiles'
import {
  setPin as setPinService,
  verifyPin as verifyPinService,
  clearPin as clearPinService,
  hasPin as hasPinService,
} from '../services/security'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [user, setUser] = useState(null)
  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [authError, setAuthError] = useState(null)
  const [pinEnabled, setPinEnabled] = useState(false)

  const loadProfile = useCallback(async (authUser) => {
    if (!authUser) {
      setProfile(null)
      setPinEnabled(false)
      return null
    }

    const nextProfile = await ensureProfile(authUser)
    setProfile(nextProfile)

    try {
      setPinEnabled(await hasPinService())
    } catch {
      setPinEnabled(false)
    }

    return nextProfile
  }, [])

  useEffect(() => {
    let active = true

    const bootstrap = async () => {
      try {
        const { data, error } = await supabase.auth.getSession()
        if (error) throw error
        if (!active) return

        const nextSession = data.session
        setSession(nextSession)
        setUser(nextSession?.user ?? null)

        if (nextSession?.user) {
          await loadProfile(nextSession.user)
        }
      } catch (error) {
        if (active) setAuthError(error)
      } finally {
        if (active) setLoading(false)
      }
    }

    bootstrap()

    const { data } = supabase.auth.onAuthStateChange(
      (_event, nextSession) => {
        if (!active) return

        setSession(nextSession)
        setUser(nextSession?.user ?? null)

        if (!nextSession?.user) {
          setProfile(null)
          setLoading(false)
          return
        }

        setLoading(true)

        // Supabase recommends deferring async work outside this callback.
        setTimeout(async () => {
          if (!active) return
          try {
            await loadProfile(nextSession.user)
          } catch (error) {
            if (active) setAuthError(error)
          } finally {
            if (active) setLoading(false)
          }
        }, 0)
      },
    )

    return () => {
      active = false
      data.subscription.unsubscribe()
    }
  }, [loadProfile])

  const signUp = useCallback(
    async ({ email, password, firstName, lastName, bio }) => {
      setAuthError(null)
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            first_name: firstName || '',
            last_name: lastName || '',
            bio: bio || '',
          },
        },
      })

      if (error) throw error
      return {
        needsEmailConfirmation: !data.session,
        user: data.user,
      }
    },
    [],
  )

  const signIn = useCallback(async ({ email, password }) => {
    setAuthError(null)
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    })
    if (error) throw error
    return data
  }, [])

  const signOut = useCallback(async () => {
    const { error } = await supabase.auth.signOut()
    if (error) throw error
  }, [])

  const updateProfile = useCallback(
    async (patch) => {
      if (!user) throw new Error('You must be signed in.')
      const updated = await updateProfileService(user.id, patch)
      setProfile(updated)
      return updated
    },
    [user],
  )

  const refreshProfile = useCallback(async () => {
    if (!user) return null
    const updated = await getProfile(user.id)
    setProfile(updated)
    return updated
  }, [user])

  const changePassword = useCallback(
    async (currentPassword, nextPassword) => {
      if (!user?.email) throw new Error('No signed-in email address found.')

      const { error: verifyError } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: currentPassword,
      })
      if (verifyError) {
        throw new Error('Current password is incorrect.')
      }

      const { error } = await supabase.auth.updateUser({
        password: nextPassword,
      })
      if (error) throw error
    },
    [user],
  )

  const setPin = useCallback(async (pin) => {
    await setPinService(pin)
    setPinEnabled(true)
  }, [])

  const verifyPin = useCallback(async (pin) => {
    return verifyPinService(pin)
  }, [])

  const clearPin = useCallback(async () => {
    await clearPinService()
    setPinEnabled(false)
  }, [])

  const value = {
    session,
    user,
    profile,
    loading,
    authError,
    pinEnabled,
    signUp,
    signIn,
    signOut,
    updateProfile,
    refreshProfile,
    changePassword,
    setPin,
    verifyPin,
    clearPin,
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) {
    throw new Error('useAuth must be used inside AuthProvider')
  }
  return context
}
