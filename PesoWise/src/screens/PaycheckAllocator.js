import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator } from 'react-native'
import { useRouter, useLocalSearchParams } from 'expo-router'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getUserSettings } from '../firebase/settings'
import { createBudgetPeriod } from '../firebase/budgetPeriods'
import { formatCurrency } from '../utils/formatCurrency'
import { radius, spacing, font } from '../theme'

const PERIOD_TYPES = [{ value:'weekly',label:'Weekly' },{ value:'biweekly',label:'Bi-weekly' },{ value:'monthly',label:'Monthly' }]

export default function PaycheckAllocator() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const router = useRouter()
  const params = useLocalSearchParams()
  const incomingAmount = params?.amount ? Number(params.amount) : 0

  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [income, setIncome] = useState(incomingAmount > 0 ? String(incomingAmount) : '')
  const [periodType, setPeriodType] = useState('monthly')
  const [allocations, setAllocations] = useState([])

  useEffect(() => {
    async function load() {
      if (!currentUser) return
      try {
        const s = await getUserSettings(currentUser.uid)
        setSettings(s)
        const defaultAllocs = s?.incomeAllocation?.length > 0
          ? s.incomeAllocation.filter(a => a.percentage > 0)
          : [{ label:'Savings', percentage: s?.savingsPercentage || 20 },{ label:'Daily Expenses', percentage: 60 },{ label:'Bills', percentage: 20 }]
        setAllocations(defaultAllocs)
      } catch (err) { console.error(err) }
      setLoading(false)
    }
    load()
  }, [currentUser])

  const incomeNum = Number(income) || 0
  const bucketAmounts = useMemo(() => allocations.map(a => ({ ...a, amount: Math.round((incomeNum * (a.percentage / 100)) * 100) / 100 })), [allocations, incomeNum])
  const totalPct = allocations.reduce((s, a) => s + (a.percentage || 0), 0)
  const allocatedAmount = bucketAmounts.reduce((s, a) => s + a.amount, 0)
  const unallocated = incomeNum - allocatedAmount

  async function handleConfirm() {
    if (!incomeNum || incomeNum <= 0) { toast.error('Enter your income amount'); return }
    setSaving(true)
    try {
      const today = new Date()
      let endDate = new Date(today)
      if (periodType === 'weekly') endDate.setDate(today.getDate() + 6)
      else if (periodType === 'biweekly') endDate.setDate(today.getDate() + 13)
      else endDate.setMonth(today.getMonth() + 1); endDate.setDate(0)
      await createBudgetPeriod(currentUser.uid, {
        startDate: today.toISOString().split('T')[0],
        endDate: endDate.toISOString().split('T')[0],
        income: incomeNum,
        budgetLimit: allocations.find(a => a.label.toLowerCase().includes('expense'))?.amount || incomeNum * 0.6,
        billsAllocation: allocations.find(a => a.label.toLowerCase().includes('bill'))?.amount || 0,
        savingsAllocation: allocations.find(a => a.label.toLowerCase().includes('saving'))?.amount || 0,
        allocations: bucketAmounts,
      })
      toast.success('Budget period created!')
      router.replace('/(tabs)')
    } catch (err) { toast.error('Failed to create period') }
    setSaving(false)
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Paycheck Allocator</Text>

      {/* Income input */}
      <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>Your Income</Text>
        <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.md, fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, backgroundColor: colors.background, textAlign: 'center' }} placeholder="₱0" placeholderTextColor={colors.textHint} keyboardType="numeric" value={income} onChangeText={setIncome} />
      </View>

      {/* Period type */}
      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm }}>Pay Period</Text>
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
        {PERIOD_TYPES.map(p => (
          <TouchableOpacity key={p.value} style={{ flex: 1, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', borderWidth: 1, borderColor: periodType === p.value ? colors.primary : colors.borderSolid, backgroundColor: periodType === p.value ? colors.primary : 'transparent' }} onPress={() => setPeriodType(p.value)}>
            <Text style={{ fontWeight: '700', fontSize: font.sm, color: periodType === p.value ? '#fff' : colors.textSecondary }}>{p.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Bucket allocations */}
      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm }}>Allocation</Text>
      {bucketAmounts.map((a, i) => (
        <View key={i} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.sm }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, flex: 1 }}>{a.label}</Text>
            <Text style={{ fontSize: font.lg, fontWeight: '800', color: colors.primary }}>{formatCurrency(a.amount)}</Text>
          </View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm }}>
            <View style={{ height: 6, flex: 1, backgroundColor: colors.borderSolid, borderRadius: 3, overflow: 'hidden' }}>
              <View style={{ height: 6, backgroundColor: colors.primary, width: `${Math.min(a.percentage, 100)}%`, borderRadius: 3 }} />
            </View>
            <Text style={{ fontSize: font.sm, color: colors.textSecondary, fontWeight: '600', minWidth: 36 }}>{a.percentage}%</Text>
          </View>
        </View>
      ))}

      {/* Unallocated */}
      <View style={{ backgroundColor: Math.abs(unallocated) < 1 ? colors.successLight : unallocated < 0 ? colors.dangerLight : colors.warningLight, borderRadius: radius.lg, padding: spacing.md, marginBottom: spacing.lg, alignItems: 'center' }}>
        <Text style={{ fontSize: font.sm, fontWeight: '700', color: Math.abs(unallocated) < 1 ? colors.success : unallocated < 0 ? colors.danger : colors.warning }}>
          {Math.abs(unallocated) < 1 ? 'Perfectly allocated ✓' : unallocated > 0 ? `${formatCurrency(unallocated)} unallocated (${(100-totalPct).toFixed(0)}%)` : `Over-allocated by ${formatCurrency(-unallocated)}`}
        </Text>
      </View>

      {/* Stacked bar */}
      {incomeNum > 0 && (
        <View style={{ height: 20, borderRadius: radius.full, overflow: 'hidden', flexDirection: 'row', marginBottom: spacing.xl }}>
          {bucketAmounts.map((a, i) => {
            const pct = incomeNum > 0 ? (a.amount / incomeNum) * 100 : 0
            const hues = [colors.primary, colors.success, colors.warning, colors.danger, '#9b59b6']
            return <View key={i} style={{ flex: pct, backgroundColor: hues[i % hues.length] }} />
          })}
        </View>
      )}

      <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 15, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleConfirm} disabled={saving}>
        {saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.base }}>Confirm Budget Period</Text>}
      </TouchableOpacity>
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
