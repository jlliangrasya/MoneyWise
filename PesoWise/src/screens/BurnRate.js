import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getTransactions } from '../firebase/transactions'
import { getActiveBudgetPeriod } from '../firebase/budgetPeriods'
import { calculateBurnRate, getBurnRateStatus } from '../engine/burnRate'
import { formatCurrency } from '../utils/formatCurrency'
import { getMonthLabel } from '../utils/dateHelpers'
import { PAGE_VERSES } from '../utils/verses'
import { radius, spacing, font } from '../theme'

export default function BurnRate() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [activePeriod, setActivePeriod] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const verse = PAGE_VERSES.burnRate
  const monthLabel = getMonthLabel()

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { const [t, ap] = await Promise.all([getTransactions(currentUser.uid), getActiveBudgetPeriod(currentUser.uid)]); setTransactions(t); setActivePeriod(ap) }
    catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const burnData = useMemo(() => {
    try { return calculateBurnRate(transactions, activePeriod, monthLabel) } catch { return null }
  }, [transactions, activePeriod, monthLabel])

  const status = burnData ? getBurnRateStatus(burnData) : 'safe'
  const statusColor = status === 'critical' ? colors.danger : status === 'warning' ? colors.warning : colors.success
  const statusLabel = status === 'critical' ? 'Critical' : status === 'warning' ? 'Watch Out' : 'On Track'

  // Daily spending for last 14 days
  const dailyData = useMemo(() => {
    const map = {}
    const today = new Date()
    for (let i = 13; i >= 0; i--) {
      const d = new Date(today); d.setDate(today.getDate() - i)
      const key = d.toISOString().split('T')[0]
      map[key] = 0
    }
    transactions.forEach(t => {
      if (t.isIncome || t.type === 'income' || t.type === 'transfer') return
      const d = t.date?.toDate ? t.date.toDate() : new Date(t.date)
      const key = d.toISOString().split('T')[0]
      if (map[key] !== undefined) map[key] += Math.abs(t.amount)
    })
    return Object.entries(map).map(([date, amt]) => ({ date: date.slice(5), amt }))
  }, [transactions])
  const maxDaily = Math.max(...dailyData.map(d => d.amt), 1)
  const safeDailyRate = burnData?.safeDailyRate || 0

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Burn Rate</Text>

      <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
        <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
      </View>

      {/* Big stat */}
      <View style={{ backgroundColor: statusColor + '15', borderRadius: radius.xl, padding: spacing.xl, alignItems: 'center', marginBottom: spacing.lg, borderWidth: 1, borderColor: statusColor + '40' }}>
        <Text style={{ fontSize: 11, color: statusColor, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 1, marginBottom: spacing.xs }}>{statusLabel}</Text>
        <Text style={{ fontSize: 48, fontWeight: '800', color: statusColor }}>{burnData ? formatCurrency(burnData.dailyRate) : '₱0'}</Text>
        <Text style={{ fontSize: font.base, color: statusColor, fontWeight: '600' }}>per day</Text>
      </View>

      {/* Stats grid */}
      {burnData && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginBottom: spacing.lg }}>
          {[['Days Remaining', burnData.daysRemaining ?? '—', colors.primary],['Safe Daily Target', formatCurrency(burnData.safeDailyRate), colors.success],['Projected Total', formatCurrency(burnData.projectedTotal), burnData.projectedTotal > (burnData.budgetLimit || Infinity) ? colors.danger : colors.textPrimary],['Budget', formatCurrency(burnData.budgetLimit || 0), colors.textPrimary]].map(([label, val, col]) => (
            <View key={label} style={{ width: '47%', backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.md }}>
              <Text style={{ fontSize: 11, color: colors.textHint, marginBottom: 4 }}>{label}</Text>
              <Text style={{ fontSize: font.md, fontWeight: '700', color: col }}>{val}</Text>
            </View>
          ))}
        </View>
      )}

      {/* Alert banner */}
      {burnData && burnData.projectedTotal > (burnData.budgetLimit || 0) && burnData.budgetLimit > 0 && (
        <View style={{ backgroundColor: colors.dangerLight, borderRadius: radius.lg, padding: spacing.lg, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.danger + '40' }}>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.danger }}>⚠️ At this pace you'll overspend by {formatCurrency(burnData.projectedTotal - burnData.budgetLimit)}</Text>
          <Text style={{ fontSize: 12, color: colors.danger, marginTop: 4 }}>Stay under {formatCurrency(safeDailyRate)}/day to stay on budget.</Text>
        </View>
      )}

      {/* Daily chart */}
      {dailyData.length > 0 && (
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>Daily Spending (Last 14 days)</Text>
          <View style={{ flexDirection: 'row', alignItems: 'flex-end', height: 80, gap: 3 }}>
            {dailyData.map(d => {
              const h = Math.max(2, (d.amt / maxDaily) * 74)
              const overLimit = safeDailyRate > 0 && d.amt > safeDailyRate
              return (
                <View key={d.date} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height: 80 }}>
                  <View style={{ width: '100%', backgroundColor: overLimit ? colors.danger + 'CC' : colors.primary + 'CC', height: h, borderRadius: 2 }} />
                </View>
              )
            })}
          </View>
          <View style={{ flexDirection: 'row', marginTop: spacing.xs }}>
            {dailyData.filter((_, i) => i % 7 === 0 || i === dailyData.length - 1).map(d => (
              <Text key={d.date} style={{ flex: 7, fontSize: 9, color: colors.textHint }}>{d.date}</Text>
            ))}
          </View>
          <View style={{ flexDirection: 'row', gap: spacing.lg, marginTop: spacing.sm }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.primary + 'CC' }} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Under limit</Text></View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}><View style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: colors.danger + 'CC' }} /><Text style={{ fontSize: 12, color: colors.textSecondary }}>Over limit</Text></View>
          </View>
        </View>
      )}
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
