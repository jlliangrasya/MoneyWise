import { createContext, useContext, useState, useEffect, useCallback } from 'react'
import {
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  updateProfile,
} from 'firebase/auth'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { auth } from '../firebase/config'
import { getUserSettings, updateUserSettings } from '../firebase/settings'

const LAST_ACTIVE_KEY = 'pesowise_lastActive'
const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000

const AuthContext = createContext()

export function useAuth() {
  return useContext(AuthContext)
}

export function AuthProvider({ children }) {
  const [currentUser, setCurrentUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [userProfile, setUserProfile] = useState(null)

  const refreshUserProfile = useCallback(async (uid) => {
    if (!uid) { setUserProfile(null); return }
    try {
      const profile = await getUserSettings(uid)
      if (profile) {
        const patch = {}
        if (profile.role === undefined) patch.role = 'user'
        if (profile.status === undefined) patch.status = 'approved'
        if (profile.couplesMode === undefined) patch.couplesMode = false
        if (profile.sharedBudgetId === undefined) patch.sharedBudgetId = null
        if (profile.businessMode === undefined) patch.businessMode = false
        if (Object.keys(patch).length > 0) {
          await updateUserSettings(uid, patch)
          Object.assign(profile, patch)
        }
        setUserProfile(profile)
      }
    } catch (e) {
      console.error('Failed to load user profile:', e)
    }
  }, [])

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (user) {
        const lastActive = await AsyncStorage.getItem(LAST_ACTIVE_KEY)
        if (lastActive && Date.now() - Number(lastActive) > THREE_DAYS_MS) {
          await AsyncStorage.removeItem(LAST_ACTIVE_KEY)
          await signOut(auth)
          return
        }
        setCurrentUser(user)
        await refreshUserProfile(user.uid)
      } else {
        setCurrentUser(null)
        setUserProfile(null)
      }
      setLoading(false)
    })
    return unsubscribe
  }, [refreshUserProfile])

  async function login(email, password) {
    return signInWithEmailAndPassword(auth, email, password)
  }

  async function signup(email, password) {
    return createUserWithEmailAndPassword(auth, email, password)
  }

  async function logout() {
    return signOut(auth)
  }

  async function resetPassword(email) {
    return sendPasswordResetEmail(auth, email)
  }

  async function updateDisplayName(name) {
    await updateProfile(auth.currentUser, { displayName: name })
    setCurrentUser({ ...auth.currentUser })
  }

  const isAdmin = userProfile?.role === 'superadmin'

  const value = {
    currentUser,
    loading,
    userProfile,
    isAdmin,
    refreshUserProfile,
    login,
    signup,
    logout,
    resetPassword,
    updateDisplayName,
  }

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  )
}
