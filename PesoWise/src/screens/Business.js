import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getBusinessTransactions, addBusinessTransaction, deleteBusinessTransaction } from '../firebase/businessTransactions'
import { formatCurrency } from '../utils/formatCurrency'
import { radius, spacing, font } from '../theme'

const SALE_CATS = ['Product Sales','Service','Delivery','Online Sales','Other Income']
const EXPENSE_CATS = ['Supplies','Packaging','Utilities','Rent','Labor','Marketing','Transport','Other Expense']
const PERIODS = ['today','week','month']
const PERIOD_LABELS = { today:'Today', week:'This Week', month:'This Month' }

function groupByDate(txns) {
  const groups = {}
  txns.forEach(t => { const d = t.date?.toDate ? t.date.toDate() : new Date(t.date); const k = d.toLocaleDateString('en-PH', { month:'short', day:'numeric', year:'numeric' }); if (!groups[k]) groups[k] = []; groups[k].push(t) })
  return Object.entries(groups).sort((a, b) => new Date(b[0]) - new Date(a[0]))
}

function filterByPeriod(txns, period) {
  const now = new Date(); const today = now.toDateString()
  return txns.filter(t => {
    const d = t.date?.toDate ? t.date.toDate() : new Date(t.date)
    if (period === 'today') return d.toDateString() === today
    if (period === 'week') { const w = new Date(now); w.setDate(now.getDate() - 6); return d >= w }
    if (period === 'month') return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear()
    return true
  })
}

export default function Business() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [txnType, setTxnType] = useState('sale')
  const [amount, setAmount] = useState('')
  const [category, setCategory] = useState('')
  const [description, setDescription] = useState('')
  const [period, setPeriod] = useState('today')
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { setTransactions(await getBusinessTransactions(currentUser.uid)) } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  async function handleAdd() {
    if (!amount || !category) { toast.error('Enter amount and category'); return }
    setSaving(true)
    try {
      await addBusinessTransaction(currentUser.uid, { type: txnType, amount: Number(amount), category, description, date: new Date().toISOString() })
      toast.success('Recorded!'); setAmount(''); setDescription(''); loadData()
    } catch { toast.error('Failed to record') }
    setSaving(false)
  }
  async function handleDelete(id) {
    Alert.alert('Delete', 'Delete this entry?', [{ text: 'Cancel', style: 'cancel' },{ text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteBusinessTransaction(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  const filtered = useMemo(() => filterByPeriod(transactions, period), [transactions, period])
  const sales = filtered.filter(t => t.type === 'sale').reduce((s, t) => s + t.amount, 0)
  const expenses = filtered.filter(t => t.type === 'expense').reduce((s, t) => s + t.amount, 0)
  const profit = sales - expenses
  const grouped = useMemo(() => groupByDate(filtered), [filtered])
  const cats = txnType === 'sale' ? SALE_CATS : EXPENSE_CATS

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Business Tracker</Text>

      {/* Entry form */}
      <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
        <View style={{ flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, overflow: 'hidden', marginBottom: spacing.md }}>
          {[['sale','+ Sale',colors.success],['expense','- Expense',colors.danger]].map(([type, label, col]) => (
            <TouchableOpacity key={type} style={{ flex: 1, paddingVertical: 10, alignItems: 'center', backgroundColor: txnType === type ? col : 'transparent' }} onPress={() => { setTxnType(type); setCategory('') }}>
              <Text style={{ fontWeight: '700', fontSize: font.sm, color: txnType === type ? '#fff' : colors.textSecondary }}>{label}</Text>
            </TouchableOpacity>
          ))}
        </View>
        <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.xl, fontWeight: '700', color: colors.textPrimary, backgroundColor: colors.background, textAlign: 'center', marginBottom: spacing.md }} placeholder="₱0" placeholderTextColor={colors.textHint} keyboardType="numeric" value={amount} onChangeText={setAmount} />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
          {cats.map(c => <TouchableOpacity key={c} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: category === c ? (txnType === 'sale' ? colors.success : colors.danger) : colors.borderSolid, backgroundColor: category === c ? (txnType === 'sale' ? colors.success : colors.danger) : 'transparent' }} onPress={() => setCategory(c)}><Text style={{ fontSize: 12, color: category === c ? '#fff' : colors.textSecondary }}>{c}</Text></TouchableOpacity>)}
        </ScrollView>
        <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.md }} placeholder="Description (optional)" placeholderTextColor={colors.textHint} value={description} onChangeText={setDescription} />
        <TouchableOpacity style={{ backgroundColor: txnType === 'sale' ? colors.success : colors.danger, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAdd} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Record</Text>}</TouchableOpacity>
      </View>

      {/* Period tabs */}
      <View style={{ flexDirection: 'row', borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, overflow: 'hidden', marginBottom: spacing.lg }}>
        {PERIODS.map(p => (
          <TouchableOpacity key={p} style={{ flex: 1, paddingVertical: 8, alignItems: 'center', backgroundColor: period === p ? colors.primary : 'transparent' }} onPress={() => setPeriod(p)}>
            <Text style={{ fontWeight: '700', fontSize: font.sm, color: period === p ? '#fff' : colors.textSecondary }}>{PERIOD_LABELS[p]}</Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* P&L summary */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
        {[['Sales', sales, colors.successLight, colors.success],['Expenses', expenses, colors.dangerLight, colors.danger],['Net Profit', profit, profit >= 0 ? colors.successLight : colors.dangerLight, profit >= 0 ? colors.success : colors.danger]].map(([label, val, bg, col]) => (
          <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
            <Text style={{ fontSize: 10, color: col, marginBottom: 2 }}>{label}</Text>
            <Text style={{ fontSize: font.sm, fontWeight: '700', color: col }}>{formatCurrency(val)}</Text>
          </View>
        ))}
      </View>

      {/* Transaction list */}
      {grouped.length === 0
        ? <Text style={{ color: colors.textHint, textAlign: 'center', marginTop: spacing.xl }}>No transactions for this period.</Text>
        : grouped.map(([date, txns]) => (
            <View key={date}>
              <Text style={{ fontSize: 12, fontWeight: '700', color: colors.textHint, textTransform: 'uppercase', letterSpacing: 0.5, marginBottom: spacing.xs, marginTop: spacing.md }}>{date}</Text>
              {txns.map(t => (
                <View key={t.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.md, marginBottom: spacing.xs, flexDirection: 'row', alignItems: 'center' }}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: t.type === 'sale' ? colors.success : colors.danger, marginRight: spacing.sm }} />
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textPrimary }}>{t.category}</Text>
                    {t.description && <Text style={{ fontSize: 12, color: colors.textHint }}>{t.description}</Text>}
                  </View>
                  <Text style={{ fontSize: font.base, fontWeight: '700', color: t.type === 'sale' ? colors.success : colors.danger, marginRight: spacing.sm }}>{t.type === 'sale' ? '+' : '-'}{formatCurrency(t.amount)}</Text>
                  <TouchableOpacity onPress={() => handleDelete(t.id)}><Ionicons name="trash-outline" size={14} color={colors.danger} /></TouchableOpacity>
                </View>
              ))}
            </View>
          ))
      }
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
