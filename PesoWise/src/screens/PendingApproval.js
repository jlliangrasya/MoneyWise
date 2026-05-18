import { useState, useEffect } from 'react'
import { View, Text, TextInput, TouchableOpacity, StyleSheet, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { updatePaymentRef, getUserSettings } from '../firebase/settings'
import { radius, spacing, font } from '../theme'

export default function PendingApproval() {
  const { colors } = useTheme()
  const { currentUser, logout, refreshUserProfile } = useAuth()
  const router = useRouter()
  const [refNumber, setRefNumber] = useState('')
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!currentUser) return
    async function check() {
      const s = await getUserSettings(currentUser.uid)
      if (s?.status === 'approved') { await refreshUserProfile(currentUser.uid); router.replace('/pin') }
      else if (s?.status === 'rejected') { router.replace('/rejected') }
      if (s?.paymentReference) { setSubmitted(true); setRefNumber(s.paymentReference) }
    }
    check()
    const t = setInterval(check, 10000)
    return () => clearInterval(t)
  }, [currentUser])

  async function handleSubmit() {
    if (!refNumber.trim()) { setError('Please enter your GCash reference number.'); return }
    setLoading(true); setError('')
    try { await updatePaymentRef(currentUser.uid, refNumber.trim()); setSubmitted(true) }
    catch { setError('Failed to save. Please try again.') }
    setLoading(false)
  }
  async function handleLogout() { await logout(); router.replace('/(auth)/login') }

  return (
    <View style={{ flex: 1, backgroundColor: colors.background, alignItems: 'center', justifyContent: 'center', padding: spacing.xl }}>
      <View style={{ width: 64, height: 64, borderRadius: radius.lg, backgroundColor: colors.primary, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg }}>
        <Text style={{ fontSize: 32, color: '#fff', fontWeight: '700' }}>₱</Text>
      </View>
      <Text style={{ fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>Account Pending</Text>

      {!submitted ? <>
        <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.lg, textAlign: 'center' }}>To activate your account, send a one-time payment via GCash.</Text>
        <View style={{ width: '100%', backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, marginBottom: spacing.lg }}>
          {[['Amount','₱399.00'],['GCash Number','0938-505-6299'],['Account Name','JI****N GR**CE B.']].map(([label, value], i) => (
            <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', padding: spacing.md, borderTopWidth: i > 0 ? StyleSheet.hairlineWidth : 0, borderTopColor: colors.borderSolid }}>
              <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>{label}</Text>
              <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{value}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary, alignSelf: 'flex-start', marginBottom: spacing.xs }}>GCash Reference Number</Text>
        <TextInput style={{ width: '100%', borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: font.base, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.surfaceSolid, marginBottom: spacing.sm }} placeholder="e.g. 1234567890123" placeholderTextColor={colors.textHint} value={refNumber} onChangeText={setRefNumber} maxLength={20} />
        {!!error && <Text style={{ fontSize: font.sm, color: colors.danger, marginBottom: spacing.sm }}>{error}</Text>}
        <TouchableOpacity style={{ width: '100%', backgroundColor: colors.primary, paddingVertical: 15, borderRadius: radius.md, alignItems: 'center', opacity: loading ? 0.7 : 1 }} onPress={handleSubmit} disabled={loading}>
          {loading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.base }}>Submit Payment</Text>}
        </TouchableOpacity>
      </> : <>
        <View style={{ width: 72, height: 72, borderRadius: 36, backgroundColor: colors.successLight, justifyContent: 'center', alignItems: 'center', marginBottom: spacing.lg }}>
          <Text style={{ fontSize: 32, color: colors.success }}>✓</Text>
        </View>
        <Text style={{ fontSize: font.sm, color: colors.textSecondary, textAlign: 'center', marginBottom: spacing.md }}>Your reference <Text style={{ fontWeight: '700' }}>{refNumber}</Text> has been received.</Text>
        <Text style={{ fontSize: font.sm, color: colors.textHint, textAlign: 'center', marginBottom: spacing.lg }}>We will verify your payment. This page updates automatically every 10 seconds.</Text>
        <View style={{ backgroundColor: colors.warningLight, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full }}>
          <Text style={{ color: colors.warning, fontWeight: '600', fontSize: font.sm }}>Waiting for approval...</Text>
        </View>
      </>}
      <TouchableOpacity onPress={handleLogout} style={{ marginTop: spacing.xxl }}>
        <Text style={{ fontSize: font.sm, color: colors.textHint }}>Log out</Text>
      </TouchableOpacity>
    </View>
  )
}
