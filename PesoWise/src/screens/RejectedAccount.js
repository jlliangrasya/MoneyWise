import { View, Text, TouchableOpacity } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { radius, spacing, font } from '../theme'

export default function RejectedAccount() {
  const { colors } = useTheme()
  const { userProfile, logout } = useAuth()
  const router = useRouter()
  async function handleLogout() { await logout(); router.replace('/(auth)/login') }
  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
      <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.dangerLight, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg }}>
        <Text style={{ fontSize: 32, color: colors.danger }}>✕</Text>
      </View>
      <Text style={{ fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>Account Not Approved</Text>
      <Text style={{ fontSize: font.base, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.lg }}>Unfortunately, your account was not approved.</Text>
      {!!userProfile?.rejectedReason && (
        <View style={{ width: '100%', backgroundColor: colors.dangerLight, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.danger + '40', padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.danger, marginBottom: spacing.xs }}>Reason</Text>
          <Text style={{ fontSize: font.base, color: colors.textPrimary }}>{userProfile.rejectedReason}</Text>
        </View>
      )}
      <Text style={{ fontSize: font.sm, color: colors.textHint, textAlign: 'center', marginBottom: spacing.xl }}>If you believe this is a mistake, please contact us.</Text>
      <TouchableOpacity style={{ backgroundColor: colors.danger, paddingHorizontal: spacing.xxl, paddingVertical: 14, borderRadius: radius.md }} onPress={handleLogout}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.base }}>Log out</Text>
      </TouchableOpacity>
    </View>
  )
}
