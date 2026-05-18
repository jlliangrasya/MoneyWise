import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getTransactions } from '../firebase/transactions'
import { getBudgets } from '../firebase/budgets'
import { getBills } from '../firebase/bills'
import { getDebts } from '../firebase/debts'
import { getSavingsGoals } from '../firebase/savingsGoals'
import { calculateHealthScore, getScoreColor } from '../engine/healthScore'
import { formatCurrency } from '../utils/formatCurrency'
import { getMonthLabel } from '../utils/dateHelpers'
import { PAGE_VERSES } from '../utils/verses'
import { radius, spacing, font } from '../theme'

const PILLAR_NAMES = { savingsRate:'Savings Rate', budgetAdherence:'Budget Adherence', billConsistency:'Bill Consistency', debtToIncome:'Debt-to-Income', emergencyFund:'Emergency Fund' }
const PILLAR_ICONS = { savingsRate:'💰', budgetAdherence:'📊', billConsistency:'📋', debtToIncome:'💳', emergencyFund:'🛡️' }
const TIPS = {
  savingsRate:'Try to save at least 20% of your income each month.',
  budgetAdherence:'Review categories where you overspend and adjust limits.',
  billConsistency:'Pay your bills on time. Set reminders for due dates.',
  debtToIncome:'Focus on paying down high-interest debt first.',
  emergencyFund:'Build an emergency fund covering at least 3 months of expenses.',
}

export default function HealthScore() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [bills, setBills] = useState([])
  const [debts, setDebts] = useState([])
  const [savingsGoals, setSavingsGoals] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showEFModal, setShowEFModal] = useState(false)
  const monthLabel = getMonthLabel()
  const verse = PAGE_VERSES.healthScore

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try {
      const [t, b, bl, d, sg] = await Promise.all([getTransactions(currentUser.uid), getBudgets(currentUser.uid), getBills(currentUser.uid), getDebts(currentUser.uid), getSavingsGoals(currentUser.uid)])
      setTransactions(t); setBudgets(b); setBills(bl); setDebts(d); setSavingsGoals(sg)
    } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const score = useMemo(() => calculateHealthScore({ transactions, budgets, bills, debts, savingsGoals, monthLabel }), [transactions, budgets, bills, debts, savingsGoals, monthLabel])

  const scoreColor = score ? (getScoreColor(score.total) === 'success' ? colors.success : getScoreColor(score.total) === 'warning' ? colors.warning : colors.danger) : colors.primary

  const weakest = score ? Object.entries(score.pillars).reduce((min, [k, v]) => v < min.v ? { k, v } : min, { k: 'savingsRate', v: 21 }) : { k: 'savingsRate', v: 0 }

  const efMonthlyExpenses = useMemo(() => {
    return transactions.filter(t => { const d = t.date?.toDate ? t.date.toDate() : new Date(t.date); const m = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']; return (m[d.getMonth()]+'-'+d.getFullYear()) === monthLabel && !t.isIncome }).reduce((s, t) => s + t.amount, 0)
  }, [transactions, monthLabel])
  const efGoal = savingsGoals.find(g => g.name?.toLowerCase().includes('emergency'))
  const efSaved = efGoal ? (efGoal.savedAmount || 0) : 0
  const efTarget3 = efMonthlyExpenses * 3
  const efTarget6 = efMonthlyExpenses * 6
  const efPct = efTarget3 > 0 ? Math.min(100, (efSaved / efTarget3) * 100) : 0
  const efMonthsCovered = efMonthlyExpenses > 0 ? efSaved / efMonthlyExpenses : 0
  const efBarColor = efMonthsCovered >= 3 ? colors.success : efMonthsCovered >= 1 ? colors.warning : colors.danger

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Financial Health Score</Text>

        <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
          <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
        </View>

        {/* Score gauge */}
        <View style={{ alignItems: 'center', marginBottom: spacing.lg }}>
          <View style={{ width: 140, height: 140, borderRadius: 70, borderWidth: 8, borderColor: scoreColor, justifyContent: 'center', alignItems: 'center', backgroundColor: scoreColor + '15' }}>
            <Text style={{ fontSize: 48, fontWeight: '800', color: scoreColor }}>{score.total}</Text>
            <Text style={{ fontSize: font.sm, fontWeight: '700', color: scoreColor }}>{score.label}</Text>
          </View>
        </View>

        {/* Top insight */}
        <View style={{ backgroundColor: scoreColor + '15', borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg, borderWidth: 1, borderColor: scoreColor + '40' }}>
          <Text style={{ fontSize: font.sm, color: colors.textPrimary, lineHeight: 20 }}>Your weakest pillar is <Text style={{ fontWeight: '700', color: scoreColor }}>{PILLAR_NAMES[weakest.k]}</Text>. {TIPS[weakest.k]}</Text>
        </View>

        {/* 5 Pillars */}
        {score && Object.entries(score.pillars).map(([key, value]) => {
          const isEF = key === 'emergencyFund'
          const pct = (value / 20) * 100
          const barColor = pct >= 75 ? colors.success : pct >= 40 ? colors.warning : colors.danger
          return (
            <TouchableOpacity key={key} activeOpacity={isEF ? 0.8 : 1} onPress={isEF ? () => setShowEFModal(true) : undefined} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                  <Text style={{ fontSize: font.lg }}>{PILLAR_ICONS[key]}</Text>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{PILLAR_NAMES[key]}</Text>
                </View>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                  <Text style={{ fontSize: font.lg, fontWeight: '800', color: barColor }}>{value}</Text>
                  <Text style={{ fontSize: font.sm, color: colors.textHint }}>/20</Text>
                  {isEF && <Ionicons name="chevron-forward" size={14} color={colors.textHint} />}
                </View>
              </View>
              <View style={{ height: 8, backgroundColor: colors.borderSolid, borderRadius: 4, overflow: 'hidden' }}>
                <View style={{ height: 8, backgroundColor: barColor, width: `${pct}%`, borderRadius: 4 }} />
              </View>
              <Text style={{ fontSize: 12, color: colors.textHint, marginTop: spacing.xs }}>{TIPS[key]}</Text>
            </TouchableOpacity>
          )
        })}

        {/* Score guide */}
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginTop: spacing.sm }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Score Guide</Text>
          {[[colors.success, '80–100', 'Excellent financial health'],[ colors.warning, '50–79', 'Fair — room to improve'],[ colors.danger, '0–49', 'Needs attention — focus on basics']].map(([col, range, desc]) => (
            <View key={range} style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }}>
              <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: col }} />
              <Text style={{ fontSize: font.sm, color: colors.textPrimary }}><Text style={{ fontWeight: '700' }}>{range}:</Text> {desc}</Text>
            </View>
          ))}
        </View>

        <View style={{ height: 80 }} />
      </ScrollView>

      {/* EF Modal */}
      <Modal visible={showEFModal} animationType="slide" transparent onRequestClose={() => setShowEFModal(false)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setShowEFModal(false)} />
          <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: '75%' }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
              <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.textPrimary }}>🛡️ Emergency Fund</Text>
              <TouchableOpacity onPress={() => setShowEFModal(false)}><Ionicons name="close" size={22} color={colors.textHint} /></TouchableOpacity>
            </View>
            <ScrollView showsVerticalScrollIndicator={false}>
              {[['Avg Monthly Expenses', formatCurrency(efMonthlyExpenses)],['× 3 months (Minimum)', formatCurrency(efTarget3)],['× 6 months (Ideal)', formatCurrency(efTarget6)]].map(([label, val]) => (
                <View key={label} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.borderSolid }}>
                  <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>{label}</Text>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{val}</Text>
                </View>
              ))}
              <View style={{ marginTop: spacing.lg }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary }}>Your savings</Text>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(efSaved)} / {formatCurrency(efTarget3)}</Text>
                </View>
                <View style={{ height: 12, backgroundColor: colors.borderSolid, borderRadius: 6, overflow: 'hidden', marginBottom: spacing.sm }}>
                  <View style={{ height: 12, backgroundColor: efBarColor, width: `${efPct}%`, borderRadius: 6 }} />
                </View>
                <Text style={{ fontSize: font.base, fontWeight: '700', color: efBarColor }}>
                  {efMonthlyExpenses > 0 ? `Covers ${efMonthsCovered.toFixed(1)} month${efMonthsCovered !== 1 ? 's' : ''} of expenses` : 'No expense data yet'}
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  )
}
