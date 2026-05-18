import { useEffect } from 'react'
import { useRouter } from 'expo-router'
import { View, ActivityIndicator, StyleSheet } from 'react-native'
import { useAuth } from '../src/contexts/AuthContext'
import { getUserSettings } from '../src/firebase/settings'
import { hasPinStored } from '../src/utils/hashPin'

export default function Index() {
  const { currentUser, loading } = useAuth()
  const router = useRouter()

  useEffect(() => {
    if (loading) return
    if (!currentUser) {
      router.replace('/(auth)/login')
      return
    }
    async function route() {
      const settings = await getUserSettings(currentUser.uid)
      const pinExists = await hasPinStored(currentUser.uid)
      if (!settings?.pinSetupCompleted || !pinExists) {
        router.replace('/pin-setup')
      } else if (!settings?.onboardingCompleted) {
        router.replace('/onboarding')
      } else if (settings?.status === 'pending') {
        router.replace('/pending-approval')
      } else if (settings?.status === 'rejected') {
        router.replace('/rejected')
      } else {
        router.replace('/pin')
      }
    }
    route()
  }, [currentUser, loading])

  return (
    <View style={styles.container}>
      <ActivityIndicator size="large" color="#4A7C6F" />
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: '#141E1C' },
})
