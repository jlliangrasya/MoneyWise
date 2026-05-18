import { createContext, useContext, useState, useEffect, useCallback, useRef } from 'react'
import { AppState } from 'react-native'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useAuth } from './AuthContext'
import { verifyPin } from '../utils/hashPin'

const LAST_ACTIVE_KEY = 'pesowise_lastActive'
const LOCK_AFTER_MS = 15 * 60 * 1000

const PinContext = createContext()

export function usePin() {
  return useContext(PinContext)
}

export function PinProvider({ children }) {
  const { currentUser } = useAuth()
  const [isPinVerified, setIsPinVerified] = useState(false)
  const hiddenAtRef = useRef(null)

  const resetPinVerified = useCallback(() => {
    setIsPinVerified(false)
  }, [])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background' || nextState === 'inactive') {
        hiddenAtRef.current = Date.now()
      } else if (nextState === 'active' && hiddenAtRef.current !== null) {
        if (Date.now() - hiddenAtRef.current >= LOCK_AFTER_MS) {
          resetPinVerified()
        }
        hiddenAtRef.current = null
      }
    })
    return () => subscription.remove()
  }, [resetPinVerified])

  useEffect(() => {
    if (!currentUser) {
      setIsPinVerified(false)
    }
  }, [currentUser])

  async function checkPin(pin) {
    if (!currentUser) return false
    const valid = await verifyPin(currentUser.uid, pin)
    if (valid) {
      setIsPinVerified(true)
      await AsyncStorage.setItem(LAST_ACTIVE_KEY, String(Date.now()))
    }
    return valid
  }

  const value = {
    isPinVerified,
    checkPin,
    resetPinVerified,
  }

  return (
    <PinContext.Provider value={value}>
      {children}
    </PinContext.Provider>
  )
}
