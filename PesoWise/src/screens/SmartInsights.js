import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, StyleSheet, ActivityIndicator, RefreshControl } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { getTransactions } from '../firebase/transactions'
import { getBudgets } from '../firebase/budgets'
import { getBills } from '../firebase/bills'
import { generateInsights } from '../engine/insightsEngine'
import { getMonthLabel } from '../utils/dateHelpers'
import { radius, spacing, font } from '../theme'

const INSIGHT_ICONS = { saving:'💰', warning:'⚠️', tip:'💡', positive:'✅', info:'📊' }

export default function SmartInsights() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const [transactions, setTransactions] = useState([])
  const [budgets, setBudgets] = useState([])
  const [bills, setBills] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const monthLabel = getMonthLabel()

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { const [t, b, bl] = await Promise.all([getTransactions(currentUser.uid), getBudgets(currentUser.uid), getBills(currentUser.uid)]); setTransactions(t); setBudgets(b); setBills(bl) }
    catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const insights = useMemo(() => {
    try { return generateInsights({ transactions, budgets, bills, monthLabel }) } catch { return [] }
  }, [transactions, budgets, bills, monthLabel])

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Smart Insights</Text>
      <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.xl }}>Personalized tips based on your financial data for {monthLabel}.</Text>
      {insights.length === 0
        ? <View style={{ alignItems: 'center', paddingTop: spacing.xl }}>
            <Ionicons name="bulb-outline" size={56} color={colors.textHint} style={{ marginBottom: spacing.lg }} />
            <Text style={{ fontSize: font.base, color: colors.textHint, textAlign: 'center' }}>No insights yet. Add more transactions to get personalized tips.</Text>
          </View>
        : insights.map((insight, i) => (
            <View key={i} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: spacing.md }}>
                <Text style={{ fontSize: 24, lineHeight: 32 }}>{INSIGHT_ICONS[insight.type] || '💡'}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.xs }}>{insight.title || insight.headline}</Text>
                  <Text style={{ fontSize: font.sm, color: colors.textSecondary, lineHeight: 20 }}>{insight.message || insight.detail}</Text>
                  {insight.tip && <Text style={{ fontSize: font.sm, color: colors.primary, fontWeight: '600', marginTop: spacing.sm }}>💡 {insight.tip}</Text>}
                </View>
              </View>
            </View>
          ))
      }
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
