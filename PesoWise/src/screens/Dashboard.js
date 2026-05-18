import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  ActivityIndicator, RefreshControl, Alert,
} from 'react-native'
import { useRouter } from 'expo-router'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getUserSettings } from '../firebase/settings'
import { getTransactions } from '../firebase/transactions'
import { getTransfers } from '../firebase/transfers'
import { getBudgets } from '../firebase/budgets'
import { getBills } from '../firebase/bills'
import { getSavingsGoals } from '../firebase/savingsGoals'
import { getDebts } from '../firebase/debts'
import { getActiveBudgetPeriod, getCompletedBudgetPeriods } from '../firebase/budgetPeriods'
import { calculateAllBankBalances } from '../engine/bankBalance'
import { calculateBudgetStatus } from '../engine/budgetStatus'
import { getMonthTotals, getPreviousMonthLabel } from '../engine/rollover'
import { calculateHealthScore, getScoreColor } from '../engine/healthScore'
import { formatCurrency } from '../utils/formatCurrency'
import { getMonthLabel, getCurrentMonthString } from '../utils/dateHelpers'
import { getDashboardVerse } from '../utils/verses'
import { radius, spacing, font } from '../theme'
import QuickAdd from '../components/QuickAdd'

const PIE_COLORS = [
  '#4a7c6f','#708e9f','#e07b54','#e8c547','#6bbf8e',
  '#b87cbf','#5b9bd5','#e87272','#7dbfa5','#f0a05a',
]

function getGreeting() {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function getFirstName(user) {
  const display = user?.displayName || user?.email || ''
  return display.split(' ')[0].split('@')[0]
}

export default function Dashboard() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const router = useRouter()

  const [settings, setSettings] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [transfers, setTransfers] = useState([])
  const [budgets, setBudgets] = useState([])
  const [bills, setBills] = useState([])
  const [savingsGoals, setSavingsGoals] = useState([])
  const [debts, setDebts] = useState([])
  const [activePeriod, setActivePeriod] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [balancesHidden, setBalancesHidden] = useState(false)
  const [quickAddOpen, setQuickAddOpen] = useState(false)

  const verse = getDashboardVerse()

  useEffect(() => {
    AsyncStorage.getItem('pesowise_hide_balances').then(v => {
      if (v === 'true') setBalancesHidden(true)
    })
  }, [])

  useEffect(() => {
    loadAll()
  }, [currentUser])

  async function loadAll() {
    if (!currentUser) return
    setLoading(true)
    try {
      const [s, txns, xfers, b, bl, sg, d, ap] = await Promise.all([
        getUserSettings(currentUser.uid),
        getTransactions(currentUser.uid),
        getTransfers(currentUser.uid),
        getBudgets(currentUser.uid),
        getBills(currentUser.uid),
        getSavingsGoals(currentUser.uid),
        getDebts(currentUser.uid),
        getActiveBudgetPeriod(currentUser.uid),
      ])
      setSettings(s)
      setTransactions(txns)
      setTransfers(xfers)
      setBudgets(b)
      setBills(bl)
      setSavingsGoals(sg)
      setDebts(d)
      setActivePeriod(ap)
    } catch (err) {
      console.error('Dashboard load error:', err)
    }
    setLoading(false)
  }

  async function handleRefresh() {
    setRefreshing(true)
    await loadAll()
    setRefreshing(false)
  }

  function toggleBalances() {
    setBalancesHidden(prev => {
      const next = !prev
      AsyncStorage.setItem('pesowise_hide_balances', String(next))
      return next
    })
  }

  const monthLabel = getMonthLabel()
  const currentMonthStr = getCurrentMonthString()
  const banks = settings?.banks || []

  const bankBalances = useMemo(
    () => calculateAllBankBalances(banks, transactions, transfers),
    [banks, transactions, transfers]
  )

  const monthTotals = useMemo(() => getMonthTotals(transactions, monthLabel), [transactions, monthLabel])
  const netCash = monthTotals.income - monthTotals.expenses

  const topBudgets = useMemo(() => {
    return budgets
      .map(b => calculateBudgetStatus(b.category, b.monthlyLimit, transactions, monthLabel))
      .sort((a, b) => b.spent - a.spent)
      .slice(0, 4)
  }, [budgets, transactions, monthLabel])

  const healthScore = useMemo(() => {
    if (!settings) return null
    return calculateHealthScore({
      transactions, budgets, savingsGoals, debts, settings,
      monthLabel, bankBalances,
    })
  }, [transactions, budgets, savingsGoals, debts, settings, bankBalances, monthLabel])

  const expenseByCategory = useMemo(() => {
    const map = {}
    transactions.forEach(t => {
      const d = t.date?.toDate ? t.date.toDate() : new Date(t.date)
      const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
      const lbl = months[d.getMonth()] + '-' + d.getFullYear()
      if (lbl !== monthLabel) return
      if (t.type === 'income' || t.type === 'transfer') return
      map[t.category] = (map[t.category] || 0) + Math.abs(t.amount || 0)
    })
    return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, 5)
  }, [transactions, monthLabel])

  const upcomingBills = useMemo(() => {
    const today = new Date()
    const in7 = new Date(); in7.setDate(today.getDate() + 7)
    return bills
      .filter(b => {
        if (!b.isActive) return false
        if (b.paidMonths?.includes(currentMonthStr)) return false
        return b.dueDay >= today.getDate() && b.dueDay <= in7.getDate() + 2
      })
      .sort((a, b) => a.dueDay - b.dueDay)
      .slice(0, 3)
  }, [bills, currentMonthStr])

  const recentTxns = useMemo(() => transactions.slice(0, 5), [transactions])

  const s = styles(colors)

  if (loading) {
    return (
      <View style={s.loadingContainer}>
        <ActivityIndicator size="large" color={colors.primary} />
      </View>
    )
  }

  const totalBalance = bankBalances.reduce((sum, b) => sum + b.balance, 0)
  const scoreColor = healthScore ? getScoreColor(healthScore.total) : colors.primary

  return (
    <>
      <ScrollView
        style={s.screen}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
      >
        {/* Header */}
        <View style={s.header}>
          <View>
            <Text style={s.greeting}>{getGreeting()},</Text>
            <Text style={s.name}>{getFirstName(currentUser)} 👋</Text>
          </View>
          {healthScore && (
            <View style={[s.scoreBadge, { backgroundColor: scoreColor + '20', borderColor: scoreColor + '40' }]}>
              <Text style={[s.scoreValue, { color: scoreColor }]}>{healthScore.total}</Text>
              <Text style={[s.scoreLabel, { color: scoreColor }]}>Health</Text>
            </View>
          )}
        </View>

        {/* Verse */}
        <View style={s.verseCard}>
          <Text style={s.verseQuote}>"{verse.quote}"</Text>
          <Text style={s.verseRef}>— {verse.reference}</Text>
        </View>

        {/* Total Balance */}
        <View style={s.card}>
          <View style={s.cardRow}>
            <Text style={s.cardLabel}>Total Balance</Text>
            <TouchableOpacity onPress={toggleBalances}>
              <Text style={[s.hideBtn, { color: colors.primary }]}>{balancesHidden ? 'Show' : 'Hide'}</Text>
            </TouchableOpacity>
          </View>
          <Text style={s.balanceAmount}>
            {balancesHidden ? '₱ ••••••' : formatCurrency(totalBalance)}
          </Text>
          <View style={s.inOutRow}>
            <View style={s.inOutItem}>
              <Text style={s.inOutLabel}>Income</Text>
              <Text style={[s.inOutValue, { color: colors.success }]}>
                {balancesHidden ? '₱ •••' : formatCurrency(monthTotals.income)}
              </Text>
            </View>
            <View style={[s.inOutItem, s.inOutBorder, { borderColor: colors.borderSolid }]}>
              <Text style={s.inOutLabel}>Expenses</Text>
              <Text style={[s.inOutValue, { color: colors.danger }]}>
                {balancesHidden ? '₱ •••' : formatCurrency(monthTotals.expenses)}
              </Text>
            </View>
            <View style={s.inOutItem}>
              <Text style={s.inOutLabel}>Net</Text>
              <Text style={[s.inOutValue, { color: netCash >= 0 ? colors.success : colors.danger }]}>
                {balancesHidden ? '₱ •••' : formatCurrency(netCash)}
              </Text>
            </View>
          </View>
        </View>

        {/* Bank Accounts */}
        {bankBalances.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Accounts</Text>
              <TouchableOpacity onPress={() => router.push('/banks')}>
                <Text style={[s.seeAll, { color: colors.primary }]}>See all</Text>
              </TouchableOpacity>
            </View>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={s.bankScroll}>
              {bankBalances.map((b, i) => (
                <View key={i} style={[s.bankCard, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
                  <Text style={[s.bankName, { color: colors.textSecondary }]} numberOfLines={1}>{b.name}</Text>
                  <Text style={[s.bankBalance, { color: b.balance < (settings?.lowBalanceAlert || 1000) ? colors.danger : colors.textPrimary }]}>
                    {balancesHidden ? '₱ •••' : formatCurrency(b.balance)}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        )}

        {/* Budget Overview */}
        {topBudgets.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Budget This Month</Text>
              <TouchableOpacity onPress={() => router.push('/(tabs)/budget')}>
                <Text style={[s.seeAll, { color: colors.primary }]}>See all</Text>
              </TouchableOpacity>
            </View>
            <View style={[s.card, { padding: 0, overflow: 'hidden' }]}>
              {topBudgets.map((b, i) => {
                const pct = Math.min(b.spent / (b.limit || 1), 1)
                const overBudget = b.spent > b.limit
                const barColor = overBudget ? colors.danger : pct > 0.8 ? colors.warning : colors.success
                return (
                  <View key={i} style={[s.budgetRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}>
                    <View style={s.budgetRowTop}>
                      <Text style={[s.budgetCat, { color: colors.textPrimary }]} numberOfLines={1}>{b.category}</Text>
                      <Text style={[s.budgetAmt, { color: overBudget ? colors.danger : colors.textSecondary }]}>
                        {formatCurrency(b.spent)} / {formatCurrency(b.limit)}
                      </Text>
                    </View>
                    <View style={[s.barTrack, { backgroundColor: colors.borderSolid }]}>
                      <View style={[s.barFill, { width: `${pct * 100}%`, backgroundColor: barColor }]} />
                    </View>
                  </View>
                )
              })}
            </View>
          </View>
        )}

        {/* Spending by Category */}
        {expenseByCategory.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Top Expenses</Text>
              <TouchableOpacity onPress={() => router.push('/reports')}>
                <Text style={[s.seeAll, { color: colors.primary }]}>Full report</Text>
              </TouchableOpacity>
            </View>
            <View style={s.card}>
              {expenseByCategory.map(([cat, amt], i) => {
                const total = expenseByCategory.reduce((s, [, a]) => s + a, 0)
                const pct = total > 0 ? (amt / total) * 100 : 0
                return (
                  <View key={cat} style={[s.catRow, i > 0 && { marginTop: 10 }]}>
                    <View style={[s.catDot, { backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }]} />
                    <Text style={[s.catName, { color: colors.textPrimary }]} numberOfLines={1}>{cat}</Text>
                    <Text style={[s.catPct, { color: colors.textHint }]}>{pct.toFixed(1)}%</Text>
                    <Text style={[s.catAmt, { color: colors.textPrimary }]}>{formatCurrency(amt)}</Text>
                  </View>
                )
              })}
            </View>
          </View>
        )}

        {/* Upcoming Bills */}
        {upcomingBills.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Upcoming Bills</Text>
              <TouchableOpacity onPress={() => router.push('/bills')}>
                <Text style={[s.seeAll, { color: colors.primary }]}>See all</Text>
              </TouchableOpacity>
            </View>
            <View style={[s.card, { padding: 0 }]}>
              {upcomingBills.map((b, i) => (
                <View key={b.id} style={[s.billRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}>
                  <Text style={[s.billName, { color: colors.textPrimary }]}>{b.name}</Text>
                  <Text style={[s.billDue, { color: colors.textHint }]}>Due {b.dueDay}th</Text>
                  <Text style={[s.billAmt, { color: colors.danger }]}>{formatCurrency(b.amount)}</Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Recent Transactions */}
        {recentTxns.length > 0 && (
          <View style={s.section}>
            <View style={s.sectionHeader}>
              <Text style={s.sectionTitle}>Recent Transactions</Text>
              <TouchableOpacity onPress={() => router.push('/transactions')}>
                <Text style={[s.seeAll, { color: colors.primary }]}>See all</Text>
              </TouchableOpacity>
            </View>
            <View style={[s.card, { padding: 0 }]}>
              {recentTxns.map((t, i) => {
                const isIncome = t.type === 'income' || t.isIncome
                const d = t.date?.toDate ? t.date.toDate() : new Date(t.date)
                return (
                  <View key={t.id} style={[s.txnRow, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid }]}>
                    <View style={s.txnLeft}>
                      <Text style={[s.txnCat, { color: colors.textPrimary }]} numberOfLines={1}>{t.category || t.description || 'Transaction'}</Text>
                      <Text style={[s.txnDate, { color: colors.textHint }]}>
                        {d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}
                        {t.bank ? ` · ${t.bank}` : ''}
                      </Text>
                    </View>
                    <Text style={[s.txnAmt, { color: isIncome ? colors.success : colors.danger }]}>
                      {isIncome ? '+' : '-'}{formatCurrency(Math.abs(t.amount))}
                    </Text>
                  </View>
                )
              })}
            </View>
          </View>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Quick Add FAB */}
      <TouchableOpacity
        style={[s.fab, { backgroundColor: colors.primary }]}
        onPress={() => setQuickAddOpen(true)}
        activeOpacity={0.85}
      >
        <Text style={s.fabText}>+</Text>
      </TouchableOpacity>

      <QuickAdd
        visible={quickAddOpen}
        onClose={() => setQuickAddOpen(false)}
        banks={banks}
        onSaved={() => { setQuickAddOpen(false); loadAll() }}
      />
    </>
  )
}

const styles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: 60 },
  loadingContainer: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  greeting: { fontSize: font.sm, color: colors.textSecondary },
  name: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary },
  scoreBadge: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    alignItems: 'center',
  },
  scoreValue: { fontSize: font.lg, fontWeight: '800' },
  scoreLabel: { fontSize: 10, fontWeight: '600' },

  verseCard: {
    backgroundColor: colors.primaryLight,
    borderRadius: radius.md,
    padding: spacing.lg,
    marginBottom: spacing.lg,
  },
  verseQuote: { fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic', lineHeight: 20, marginBottom: 4 },
  verseRef: { fontSize: 11, color: colors.primary, fontWeight: '600' },

  card: {
    backgroundColor: colors.surfaceSolid,
    borderRadius: radius.lg,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSolid,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 8,
    elevation: 2,
  },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
  cardLabel: { fontSize: font.sm, color: colors.textSecondary, fontWeight: '500' },
  hideBtn: { fontSize: font.sm, fontWeight: '600' },
  balanceAmount: { fontSize: font.xxl, fontWeight: '800', color: colors.textPrimary, marginBottom: spacing.md },

  inOutRow: { flexDirection: 'row' },
  inOutItem: { flex: 1, alignItems: 'center' },
  inOutBorder: { borderLeftWidth: StyleSheet.hairlineWidth, borderRightWidth: StyleSheet.hairlineWidth },
  inOutLabel: { fontSize: 11, color: colors.textHint, marginBottom: 2 },
  inOutValue: { fontSize: font.base, fontWeight: '700' },

  section: { marginBottom: spacing.lg },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sectionTitle: { fontSize: font.base, fontWeight: '700', color: colors.textPrimary },
  seeAll: { fontSize: font.sm, fontWeight: '600' },

  bankScroll: { flexDirection: 'row' },
  bankCard: {
    width: 140,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    marginRight: spacing.sm,
  },
  bankName: { fontSize: 11, fontWeight: '500', marginBottom: 4 },
  bankBalance: { fontSize: font.base, fontWeight: '700' },

  budgetRow: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  budgetRowTop: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 },
  budgetCat: { fontSize: font.sm, fontWeight: '600', flex: 1, marginRight: 8 },
  budgetAmt: { fontSize: font.sm },
  barTrack: { height: 6, borderRadius: 3, overflow: 'hidden' },
  barFill: { height: 6, borderRadius: 3 },

  catRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  catDot: { width: 10, height: 10, borderRadius: 3 },
  catName: { flex: 1, fontSize: font.sm, fontWeight: '500' },
  catPct: { fontSize: 12, minWidth: 36, textAlign: 'right' },
  catAmt: { fontSize: font.sm, fontWeight: '600', minWidth: 80, textAlign: 'right' },

  billRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  billName: { flex: 1, fontSize: font.sm, fontWeight: '500' },
  billDue: { fontSize: 12, marginRight: spacing.sm },
  billAmt: { fontSize: font.sm, fontWeight: '700' },

  txnRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  txnLeft: { flex: 1, marginRight: 8 },
  txnCat: { fontSize: font.sm, fontWeight: '500' },
  txnDate: { fontSize: 12, marginTop: 2 },
  txnAmt: { fontSize: font.sm, fontWeight: '700' },

  fab: {
    position: 'absolute',
    right: spacing.xl,
    bottom: 90,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 6,
  },
  fabText: { fontSize: 28, color: '#fff', lineHeight: 30, fontWeight: '400' },
})
