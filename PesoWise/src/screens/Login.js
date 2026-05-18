import { useState } from 'react'
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  KeyboardAvoidingView, Platform, ScrollView, ActivityIndicator, Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getUserSettings, createUserSettings } from '../firebase/settings'
import { hasPinStored } from '../utils/hashPin'
import { radius, spacing, font } from '../theme'

export default function Login() {
  const { colors } = useTheme()
  const { login, signup, resetPassword } = useAuth()
  const router = useRouter()

  const [isSignup, setIsSignup] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [resetSent, setResetSent] = useState(false)

  async function handleRouting(user) {
    let settings = await getUserSettings(user.uid)
    if (!settings) {
      settings = await createUserSettings(user.uid, user.email || '')
    }
    const pinExists = await hasPinStored(user.uid)
    if (!settings.pinSetupCompleted || !pinExists) {
      router.replace('/pin-setup')
    } else if (!settings.onboardingCompleted) {
      router.replace('/onboarding')
    } else if (settings.status === 'pending') {
      router.replace('/pending-approval')
    } else if (settings.status === 'rejected') {
      router.replace('/rejected')
    } else {
      router.replace('/pin')
    }
  }

  async function handleSubmit() {
    if (!email || !password) {
      setError('Please fill in all fields.')
      return
    }
    setError('')
    setLoading(true)
    try {
      let result
      if (isSignup) {
        result = await signup(email, password)
      } else {
        result = await login(email, password)
      }
      await handleRouting(result.user)
    } catch (err) {
      if (err.code === 'auth/user-not-found') setError('No account found with this email.')
      else if (err.code === 'auth/wrong-password') setError('Incorrect password.')
      else if (err.code === 'auth/invalid-credential') setError('Invalid email or password.')
      else if (err.code === 'auth/email-already-in-use') setError('Email already registered.')
      else if (err.code === 'auth/weak-password') setError('Password must be at least 6 characters.')
      else if (err.code === 'auth/invalid-email') setError('Please enter a valid email address.')
      else setError(err.message || 'Something went wrong.')
    }
    setLoading(false)
  }

  async function handleForgotPassword() {
    if (!email) {
      setError('Enter your email first, then tap forgot password.')
      return
    }
    try {
      await resetPassword(email)
      setResetSent(true)
      setError('')
    } catch {
      setError('Could not send reset email. Check the address.')
    }
  }

  const s = styles(colors)

  return (
    <KeyboardAvoidingView
      style={s.flex}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={s.container} keyboardShouldPersistTaps="handled">
        <View style={s.logoContainer}>
          <View style={s.logo}>
            <Text style={s.logoText}>₱</Text>
          </View>
          <Text style={s.title}>Peso Wise</Text>
          <Text style={s.subtitle}>Your personal finance tracker</Text>
        </View>

        <View style={s.form}>
          <View style={s.fieldGroup}>
            <Text style={s.label}>Email</Text>
            <TextInput
              style={s.input}
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              placeholderTextColor={colors.textHint}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
            />
          </View>

          <View style={s.fieldGroup}>
            <Text style={s.label}>Password</Text>
            <View style={s.passwordRow}>
              <TextInput
                style={[s.input, s.passwordInput]}
                value={password}
                onChangeText={setPassword}
                placeholder="Enter password"
                placeholderTextColor={colors.textHint}
                secureTextEntry={!showPassword}
                autoCapitalize="none"
              />
              <TouchableOpacity style={s.showBtn} onPress={() => setShowPassword(p => !p)}>
                <Text style={s.showBtnText}>{showPassword ? 'Hide' : 'Show'}</Text>
              </TouchableOpacity>
            </View>
          </View>

          {!!error && <Text style={s.error}>{error}</Text>}
          {resetSent && <Text style={s.successMsg}>Password reset email sent!</Text>}

          <TouchableOpacity
            style={[s.primaryBtn, loading && s.primaryBtnDisabled]}
            onPress={handleSubmit}
            disabled={loading}
            activeOpacity={0.85}
          >
            {loading
              ? <ActivityIndicator color="#fff" />
              : <Text style={s.primaryBtnText}>{isSignup ? 'Sign up' : 'Sign in'}</Text>
            }
          </TouchableOpacity>

          <View style={s.links}>
            <TouchableOpacity onPress={() => { setIsSignup(p => !p); setError('') }}>
              <Text style={s.link}>
                {isSignup ? 'Already have an account? Sign in' : "Don't have an account? Sign up"}
              </Text>
            </TouchableOpacity>
            {!isSignup && (
              <TouchableOpacity onPress={handleForgotPassword}>
                <Text style={s.link}>Forgot password?</Text>
              </TouchableOpacity>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = (colors) => StyleSheet.create({
  flex: { flex: 1, backgroundColor: colors.background },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  logoContainer: { alignItems: 'center', marginBottom: spacing.xxl },
  logo: {
    width: 72,
    height: 72,
    borderRadius: radius.lg,
    backgroundColor: colors.primary,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.md,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.35,
    shadowRadius: 16,
    elevation: 8,
  },
  logoText: { fontSize: 36, color: '#fff', fontWeight: '700' },
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: 4 },
  subtitle: { fontSize: font.sm, color: colors.textSecondary },
  form: { width: '100%', maxWidth: 400 },
  fieldGroup: { marginBottom: spacing.lg },
  label: { fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, marginBottom: spacing.xs },
  input: {
    backgroundColor: colors.surfaceSolid,
    borderWidth: 1,
    borderColor: colors.borderSolid,
    borderRadius: radius.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    fontSize: font.base,
    color: colors.textPrimary,
  },
  passwordRow: { flexDirection: 'row', alignItems: 'center' },
  passwordInput: { flex: 1, borderTopRightRadius: 0, borderBottomRightRadius: 0 },
  showBtn: {
    backgroundColor: colors.surfaceSolid,
    borderWidth: 1,
    borderLeftWidth: 0,
    borderColor: colors.borderSolid,
    borderTopRightRadius: radius.md,
    borderBottomRightRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  showBtnText: { fontSize: font.sm, color: colors.primary, fontWeight: '600' },
  error: { fontSize: font.sm, color: colors.danger, marginBottom: spacing.md, textAlign: 'center' },
  successMsg: { fontSize: font.sm, color: colors.success, marginBottom: spacing.md, textAlign: 'center' },
  primaryBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 15,
    alignItems: 'center',
    marginTop: spacing.sm,
    shadowColor: colors.primary,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 4,
  },
  primaryBtnDisabled: { opacity: 0.7 },
  primaryBtnText: { color: '#fff', fontSize: font.base, fontWeight: '700' },
  links: { marginTop: spacing.xl, alignItems: 'center', gap: spacing.md },
  link: { fontSize: font.sm, color: colors.primary, fontWeight: '500' },
})
