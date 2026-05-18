import { useState } from 'react'
import { View, Text, TouchableOpacity, StyleSheet, Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { savePin } from '../utils/hashPin'
import { updateUserSettings } from '../firebase/settings'
import { radius, spacing, font } from '../theme'

const DIGITS = [['1','2','3'],['4','5','6'],['7','8','9'],['','0','⌫']]

export default function PinSetup() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const router = useRouter()
  const [step, setStep] = useState('set') // 'set' | 'confirm'
  const [pin, setPin] = useState('')
  const [firstPin, setFirstPin] = useState('')
  const [error, setError] = useState('')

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
      if (step === 'set') {
        setFirstPin(next)
        setPin('')
        setStep('confirm')
        setError('')
      } else {
        if (next === firstPin) {
          handleSave(next)
        } else {
          setError('PINs do not match. Try again.')
          setPin('')
          setStep('set')
          setFirstPin('')
        }
      }
    }
  }

  async function handleSave(confirmedPin) {
    try {
      await savePin(currentUser.uid, confirmedPin)
      await updateUserSettings(currentUser.uid, { pinSetupCompleted: true })
      router.replace('/onboarding')
    } catch {
      setError('Failed to save PIN. Please try again.')
      setPin('')
      setStep('set')
      setFirstPin('')
    }
  }

  const s = styles(colors)

  return (
    <View style={s.container}>
      <Text style={s.title}>Set Your PIN</Text>
      <Text style={s.subtitle}>
        {step === 'set' ? 'Choose a 6-digit PIN to secure your account' : 'Confirm your PIN'}
      </Text>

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
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm },
  subtitle: { fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.xxl, textAlign: 'center' },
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
})
