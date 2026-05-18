import { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { usePin } from '../contexts/PinContext'
import { useTheme } from '../contexts/ThemeContext'
import { radius, spacing, font } from '../theme'

const DIGITS = [['1','2','3'],['4','5','6'],['7','8','9'],['','0','⌫']]

export default function PinEntry() {
  const { colors } = useTheme()
  const { currentUser, logout } = useAuth()
  const { checkPin } = usePin()
  const router = useRouter()
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [shake, setShake] = useState(false)

  function handleDigit(d) {
    if (d === '') return
    if (d === '⌫') {
      setPin(p => p.slice(0, -1))
      return
    }
    if (pin.length >= 6) return
    const next = pin + d
    setPin(next)
    if (next.length === 6) {
      verify(next)
    }
  }

  async function verify(entered) {
    const valid = await checkPin(entered)
    if (valid) {
      router.replace('/(tabs)')
    } else {
      setError('Incorrect PIN. Try again.')
      setPin('')
    }
  }

  async function handleLogout() {
    await logout()
    router.replace('/(auth)/login')
  }

  const s = styles(colors)

  return (
    <View style={s.container}>
      <View style={s.header}>
        <Text style={s.greeting}>
          Hi, {currentUser?.displayName || currentUser?.email?.split('@')[0] || 'there'} 👋
        </Text>
        <Text style={s.title}>Enter your PIN</Text>
      </View>

      <View style={s.dots}>
        {Array.from({ length: 6 }).map((_, i) => (
          <View key={i} style={[s.dot, i < pin.length && s.dotFilled]} />
        ))}
      </View>

      {!!error && <Text style={s.error}>{error}</Text>}

      <View style={s.numpad}>
        {DIGITS.map((row, ri) => (
          <View key={ri} style={s.row}>
            {row.map((d, di) => (
              <TouchableOpacity
                key={di}
                style={[s.key, d === '' && s.keyEmpty]}
                onPress={() => handleDigit(d)}
                disabled={d === ''}
                activeOpacity={0.7}
              >
                <Text style={[s.keyText, d === '⌫' && s.backspace]}>{d}</Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>

      <TouchableOpacity onPress={handleLogout} style={s.logoutBtn}>
        <Text style={s.logoutText}>Sign out</Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = (colors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  header: { alignItems: 'center', marginBottom: spacing.xxl },
  greeting: { fontSize: font.base, color: colors.textSecondary, marginBottom: spacing.xs },
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary },
  dots: { flexDirection: 'row', gap: 12, marginBottom: spacing.xl },
  dot: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: 'transparent',
  },
  dotFilled: { backgroundColor: colors.primary },
  error: { fontSize: font.sm, color: colors.danger, marginBottom: spacing.md },
  numpad: { gap: spacing.md, marginTop: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.md },
  key: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.surfaceSolid,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.borderSolid,
  },
  keyEmpty: { backgroundColor: 'transparent', borderColor: 'transparent' },
  keyText: { fontSize: font.xl, fontWeight: '600', color: colors.textPrimary },
  backspace: { fontSize: font.md },
  logoutBtn: { marginTop: spacing.xxl },
  logoutText: { fontSize: font.sm, color: colors.textHint },
})
