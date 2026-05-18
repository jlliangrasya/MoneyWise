import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Switch, Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { radius, spacing, font } from '../theme'

const MENU_ITEMS = [
  { label: 'Transactions', icon: 'list-outline', route: '/transactions' },
  { label: 'Bills & Subscriptions', icon: 'receipt-outline', route: '/bills' },
  { label: 'Savings Goals', icon: 'save-outline', route: '/savings' },
  { label: 'Investments', icon: 'trending-up-outline', route: '/investments' },
  { label: 'Debt Planner', icon: 'trending-down-outline', route: '/debt' },
  { label: 'Loan Tracker', icon: 'cash-outline', route: '/loans' },
  { label: 'Health Score', icon: 'heart-outline', route: '/health' },
  { label: 'Smart Insights', icon: 'bulb-outline', route: '/insights' },
  { label: 'Reports', icon: 'bar-chart-outline', route: '/reports' },
  { label: 'Challenges', icon: 'trophy-outline', route: '/challenges' },
  { label: 'Burn Rate', icon: 'flame-outline', route: '/burn-rate' },
  { label: 'Paycheck Allocator', icon: 'wallet-outline', route: '/paycheck' },
]

export default function More() {
  const { colors, isDark, toggleTheme } = useTheme()
  const { currentUser, userProfile, logout, isAdmin } = useAuth()
  const router = useRouter()
  const insets = useSafeAreaInsets()

  const businessMode = userProfile?.businessMode || false
  const couplesMode = userProfile?.couplesMode || false

  async function handleLogout() {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out', style: 'destructive',
        onPress: async () => {
          await logout()
          router.replace('/(auth)/login')
        },
      },
    ])
  }

  const s = styles(colors)
  const name = currentUser?.displayName || currentUser?.email?.split('@')[0] || 'User'

  return (
    <ScrollView
      style={s.screen}
      contentContainerStyle={[s.content, { paddingTop: 60 + insets.top / 2 }]}
      showsVerticalScrollIndicator={false}
    >
      {/* Profile header */}
      <View style={[s.profileCard, { backgroundColor: colors.primary }]}>
        <View style={s.avatar}>
          <Text style={s.avatarText}>{name.charAt(0).toUpperCase()}</Text>
        </View>
        <View>
          <Text style={s.profileName}>{name}</Text>
          <Text style={s.profileEmail}>{currentUser?.email}</Text>
          {isAdmin && <Text style={s.adminBadge}>Superadmin</Text>}
        </View>
      </View>

      {/* Theme toggle */}
      <View style={[s.themeRow, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
        <Ionicons name={isDark ? 'moon-outline' : 'sunny-outline'} size={20} color={colors.textSecondary} />
        <Text style={[s.themeLabel, { color: colors.textPrimary }]}>{isDark ? 'Dark Mode' : 'Light Mode'}</Text>
        <Switch
          value={isDark}
          onValueChange={toggleTheme}
          trackColor={{ false: colors.borderSolid, true: colors.primary }}
          thumbColor="#fff"
        />
      </View>

      {/* Main menu */}
      <Text style={[s.sectionLabel, { color: colors.textHint }]}>Features</Text>
      <View style={[s.menuCard, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
        {MENU_ITEMS.map((item, i) => (
          <TouchableOpacity
            key={item.route}
            style={[s.menuRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}
            onPress={() => router.push(item.route)}
            activeOpacity={0.7}
          >
            <View style={[s.menuIcon, { backgroundColor: colors.primaryLight }]}>
              <Ionicons name={item.icon} size={18} color={colors.primary} />
            </View>
            <Text style={[s.menuLabel, { color: colors.textPrimary }]}>{item.label}</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
          </TouchableOpacity>
        ))}

        {businessMode && (
          <TouchableOpacity
            style={[s.menuRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}
            onPress={() => router.push('/business')}
            activeOpacity={0.7}
          >
            <View style={[s.menuIcon, { backgroundColor: colors.warningLight }]}>
              <Ionicons name="storefront-outline" size={18} color={colors.warning} />
            </View>
            <Text style={[s.menuLabel, { color: colors.textPrimary }]}>Business Tracker</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
          </TouchableOpacity>
        )}
      </View>

      {/* Settings & Admin */}
      <Text style={[s.sectionLabel, { color: colors.textHint }]}>Account</Text>
      <View style={[s.menuCard, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
        <TouchableOpacity style={s.menuRow} onPress={() => router.push('/settings')} activeOpacity={0.7}>
          <View style={[s.menuIcon, { backgroundColor: colors.primaryLight }]}>
            <Ionicons name="settings-outline" size={18} color={colors.primary} />
          </View>
          <Text style={[s.menuLabel, { color: colors.textPrimary }]}>Settings</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
        </TouchableOpacity>

        {isAdmin && (
          <TouchableOpacity
            style={[s.menuRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}
            onPress={() => router.push('/admin')}
            activeOpacity={0.7}
          >
            <View style={[s.menuIcon, { backgroundColor: colors.dangerLight }]}>
              <Ionicons name="shield-outline" size={18} color={colors.danger} />
            </View>
            <Text style={[s.menuLabel, { color: colors.textPrimary }]}>Admin Panel</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
          </TouchableOpacity>
        )}

        <TouchableOpacity
          style={[s.menuRow, { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}
          onPress={handleLogout}
          activeOpacity={0.7}
        >
          <View style={[s.menuIcon, { backgroundColor: colors.dangerLight }]}>
            <Ionicons name="log-out-outline" size={18} color={colors.danger} />
          </View>
          <Text style={[s.menuLabel, { color: colors.danger }]}>Sign Out</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textHint} />
        </TouchableOpacity>
      </View>

      <Text style={[s.version, { color: colors.textHint }]}>Peso Wise v1.0.0</Text>
      <View style={{ height: insets.bottom + 80 }} />
    </ScrollView>
  )
}

const styles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },

  profileCard: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg,
  },
  avatar: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { fontSize: font.xl, fontWeight: '700', color: '#fff' },
  profileName: { fontSize: font.base, fontWeight: '700', color: '#fff' },
  profileEmail: { fontSize: font.sm, color: 'rgba(255,255,255,0.8)' },
  adminBadge: {
    fontSize: 11, color: '#fff', fontWeight: '600',
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full,
    alignSelf: 'flex-start', marginTop: 4,
  },

  themeRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    borderRadius: radius.lg, padding: spacing.lg,
    marginBottom: spacing.lg, borderWidth: StyleSheet.hairlineWidth,
  },
  themeLabel: { flex: 1, fontSize: font.base, fontWeight: '500' },

  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: spacing.sm },

  menuCard: {
    borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden', marginBottom: spacing.lg,
  },
  menuRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    padding: spacing.lg,
  },
  menuIcon: { width: 32, height: 32, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  menuLabel: { flex: 1, fontSize: font.base, fontWeight: '500' },

  version: { textAlign: 'center', fontSize: 12, marginBottom: spacing.md },
})
