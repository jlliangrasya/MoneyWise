import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getTransactions } from '../firebase/transactions'
import { getBudgets } from '../firebase/budgets'
import { getCompletedBudgetPeriods } from '../firebase/budgetPeriods'
import { calculateBudgetStatus } from '../engine/budgetStatus'
import { formatCurrency } from '../utils/formatCurrency'
import { getMonthLabel } from '../utils/dateHelpers'
import { PAGE_VERSES } from '../utils/verses'
import { radius, spacing, font } from '../theme'

const MONTHS = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

function getMonthOptions(transactions) {
  const set = new Set()
  transactions.forEach(t => { const d = t.date?.toDate ? t.date.toDate() : new Date(t.date); set.add(MONTHS[d.getMonth()]+'-'+d.getFullYear()) })
  return [...set].sort((a, b) => { const [ma, ya] = a.split('-'); const [mb, yb] = b.split('-'); return (Number(yb)*12 + MONTHS.indexOf(mb)) - (Number(ya)*12 + MONTHS.indexOf(ma)) })
}

export default function Reports() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [completedPeriods, setCompletedPeriods] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [selectedMonth, setSelectedMonth] = useState(getMonthLabel())
  const verse = PAGE_VERSES.reports

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { const [t, b, cp] = await Promise.all([getTransactions(currentUser.uid), getBudgets(currentUser.uid), getCompletedBudgetPeriods(currentUser.uid)]); setTransactions(t); setBudgets(b); setCompletedPeriods(cp || []) }
    catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const monthOptions = useMemo(() => getMonthOptions(transactions), [transactions])

  const monthTxns = useMemo(() => {
    return transactions.filter(t => { const d = t.date?.toDate ? t.date.toDate() : new Date(t.date); return MONTHS[d.getMonth()]+'-'+d.getFullYear() === selectedMonth })
  }, [transactions, selectedMonth])

  const income = monthTxns.filter(t => t.isIncome || t.type === 'income').reduce((s, t) => s + Math.abs(t.amount), 0)
  const expenses = monthTxns.filter(t => !t.isIncome && t.type !== 'income' && t.type !== 'transfer').reduce((s, t) => s + Math.abs(t.amount), 0)

  const byCategory = useMemo(() => {
    const map = {}
    monthTxns.filter(t => !t.isIncome && t.type !== 'income' && t.type !== 'transfer').forEach(t => { map[t.category] = (map[t.category] || 0) + Math.abs(t.amount) })
    return Object.entries(map).sort((a, b) => b[1] - a[1])
  }, [monthTxns])

  const budgetStatuses = useMemo(() => budgets.map(b => ({ ...b, status: calculateBudgetStatus(b.category, b.monthlyLimit, transactions, selectedMonth) })).sort((a, b) => b.status.spent - a.status.spent), [budgets, transactions, selectedMonth])

  // Last 6 months income/expense trend
  const trend = useMemo(() => {
    const now = new Date()
    return Array.from({ length: 6 }, (_, i) => {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const label = MONTHS[d.getMonth()]+'-'+d.getFullYear()
      const monthTx = transactions.filter(t => { const td = t.date?.toDate ? t.date.toDate() : new Date(t.date); return MONTHS[td.getMonth()]+'-'+td.getFullYear() === label })
      const inc = monthTx.filter(t => t.isIncome || t.type === 'income').reduce((s, t) => s + Math.abs(t.amount), 0)
      const exp = monthTx.filter(t => !t.isIncome && t.type !== 'income' && t.type !== 'transfer').reduce((s, t) => s + Math.abs(t.amount), 0)
      return { label: MONTHS[d.getMonth()]+' '+(d.getFullYear()+'').slice(2), inc, exp }
    }).reverse()
  }, [transactions])
  const maxTrend = Math.max(...trend.flatMap(t => [t.inc, t.exp]), 1)

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Reports</Text>

      <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
        <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
      </View>

      {/* Month selector */}
      <View style={{ marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textSecondary, marginBottom: spacing.sm }}>Select Month</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          {monthOptions.map(m => (
            <TouchableOpacity key={m} style={{ paddingHorizontal: spacing.md, paddingVertical: 8, borderRadius: radius.full, borderWidth: 1, marginRight: spacing.sm, borderColor: selectedMonth === m ? colors.primary : colors.borderSolid, backgroundColor: selectedMonth === m ? colors.primary : 'transparent' }} onPress={() => setSelectedMonth(m)}>
              <Text style={{ fontSize: font.sm, fontWeight: '600', color: selectedMonth === m ? '#fff' : colors.textSecondary }}>{m}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>

      {/* Month summary */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
        {[['Income', income, colors.successLight, colors.success],['Expenses', expenses, colors.dangerLight, colors.danger],['Net', income - expenses, (income-expenses) >= 0 ? colors.successLight : colors.dangerLight, (income-expenses) >= 0 ? colors.success : colors.danger]].map(([label, val, bg, col]) => (
          <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
            <Text style={{ fontSize: 10, color: col, marginBottom: 2 }}>{label}</Text>
            <Text style={{ fontSize: font.sm, fontWeight: '700', color: col }}>{formatCurrency(val)}</Text>
          </View>
        ))}
      </View>

      {/* 6-month trend */}
      <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Income vs Expenses (6 months)</Text>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 6, marginBottom: spacing.sm }}>
          {trend.map(t => (
            <View key={t.label} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 80 }}>
              <View style={{ width: '100%', flexDirection: 'row', alignItems: 'flex-end', gap: 1, justifyContent: 'center', height: 70 }}>
                <View style={{ flex: 1, backgroundColor: colors.success + '80', height: Math.max(2, (t.inc / maxTrend) * 68), borderRadius: 2 }} />
                <View style={{ flex: 1, backgroundColor: colors.danger + '80', height: Math.max(2, (t.exp / maxTrend) * 68), borderRadius: 2 }} />
              </View>
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {trend.map(t => <Text key={t.label} style={{ flex: 1, fontSize: 9, color: colors.textHint, textAlign: 'center' }}>{t.label}</Text>)}
        </View>
        <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.success + '80' }} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Income</Text></View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.danger + '80' }} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Expenses</Text></View>
        </View>
      </View>

      {/* Spending by category */}
      {byCategory.length > 0 && (
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Spending by Category — {selectedMonth}</Text>
          {byCategory.map(([cat, amt], i) => {
            const pct = expenses > 0 ? (amt / expenses) * 100 : 0
            return (
              <View key={cat} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '500', color: colors.textPrimary, flex: 1 }} numberOfLines={1}>{cat}</Text>
                  <Text style={{ fontSize: font.sm, color: colors.textHint }}>{pct.toFixed(1)}%</Text>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary, minWidth: 80, textAlign: 'right' }}>{formatCurrency(amt)}</Text>
                </View>
                <View style={{ height: 6, backgroundColor: colors.borderSolid, borderRadius: 3, overflow: 'hidden' }}>
                  <View style={{ height: 6, backgroundColor: colors.primary, width: `${pct}%`, borderRadius: 3 }} />
                </View>
              </View>
            )
          })}
        </View>
      )}

      {/* Budget vs Actual */}
      {budgetStatuses.length > 0 && (
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Budget vs Actual</Text>
          {budgetStatuses.map(b => {
            const pct = Math.min((b.status.spent / (b.monthlyLimit || 1)) * 100, 100)
            const over = b.status.spent > b.monthlyLimit
            return (
              <View key={b.id} style={{ marginBottom: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '500', color: colors.textPrimary, flex: 1 }} numberOfLines={1}>{b.category}</Text>
                  <Text style={{ fontSize: font.sm, color: over ? colors.danger : colors.textSecondary }}>{formatCurrency(b.status.spent)} / {formatCurrency(b.monthlyLimit)}</Text>
                </View>
                <View style={{ height: 6, backgroundColor: colors.borderSolid, borderRadius: 3, overflow: 'hidden' }}>
                  <View style={{ height: 6, backgroundColor: over ? colors.danger : pct > 80 ? colors.warning : colors.success, width: `${pct}%`, borderRadius: 3 }} />
                </View>
              </View>
            )
          })}
        </View>
      )}

      {/* Completed periods */}
      {completedPeriods.length > 0 && (
        <View style={{ marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Past Budget Periods</Text>
          {completedPeriods.slice(0, 5).map((p, i) => {
            const startDate = p.startDate?.toDate ? p.startDate.toDate() : new Date(p.startDate)
            const endDate = p.endDate?.toDate ? p.endDate.toDate() : new Date(p.endDate)
            const onBudget = (p.totalExpenses || 0) <= (p.budgetLimit || 0)
            return (
              <View key={i} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.sm }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm }}>
                  <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textPrimary }}>{startDate.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })} – {endDate.toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' })}</Text>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full, backgroundColor: onBudget ? colors.successLight : colors.dangerLight }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: onBudget ? colors.success : colors.danger }}>{onBudget ? 'On Budget' : 'Over Budget'}</Text>
                  </View>
                </View>
                {p.budgetLimit > 0 && (
                  <View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: 12, color: colors.textHint }}>Expenses</Text>
                      <Text style={{ fontSize: 12, color: colors.textSecondary }}>{formatCurrency(p.totalExpenses || 0)} / {formatCurrency(p.budgetLimit)}</Text>
                    </View>
                    <View style={{ height: 4, backgroundColor: colors.borderSolid, borderRadius: 2, overflow: 'hidden' }}>
                      <View style={{ height: 4, backgroundColor: onBudget ? colors.success : colors.danger, width: `${Math.min(((p.totalExpenses || 0) / p.budgetLimit) * 100, 100)}%`, borderRadius: 2 }} />
                    </View>
                  </View>
                )}
              </View>
            )
          })}
        </View>
      )}

      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
