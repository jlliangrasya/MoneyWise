import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getBills, addBill, deleteBill, markBillPaid, markBillUnpaid } from '../firebase/bills'
import { getUserSettings } from '../firebase/settings'
import { formatCurrency } from '../utils/formatCurrency'
import { getCurrentMonthString } from '../utils/dateHelpers'
import { BILL_FREQUENCIES } from '../utils/categories'
import { getBillsVerse } from '../utils/verses'
import { radius, spacing, font } from '../theme'

const STATUS_COLOR = { paid: 'success', dueSoon: 'warning', overdue: 'danger', upcoming: 'primary' }
const STATUS_LABEL = { paid: 'Paid', dueSoon: 'Due Soon', overdue: 'Overdue', upcoming: 'Upcoming' }

export default function Bills() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [bills, setBills] = useState([])
  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [dueDay, setDueDay] = useState('')
  const [frequency, setFrequency] = useState('Monthly')
  const [bank, setBank] = useState('')
  const [saving, setSaving] = useState(false)
  const currentMonthStr = getCurrentMonthString()
  const verse = getBillsVerse()

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { const [bl, s] = await Promise.all([getBills(currentUser.uid), getUserSettings(currentUser.uid)]); setBills(bl); setSettings(s) }
    catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const processedBills = useMemo(() => {
    const today = new Date()
    return bills.filter(b => b.isActive).map(b => {
      const isPaid = b.paidMonths?.includes(currentMonthStr)
      const paymentEntry = (b.paymentHistory || []).find(p => p.month === currentMonthStr)
      const paidAt = paymentEntry?.paidAt?.toDate ? paymentEntry.paidAt.toDate() : paymentEntry?.paidAt ? new Date(paymentEntry.paidAt) : null
      const daysUntilDue = b.dueDay - today.getDate()
      let status = 'upcoming'
      if (isPaid) status = 'paid'
      else if (daysUntilDue < 0) status = 'overdue'
      else if (daysUntilDue <= 7) status = 'dueSoon'
      return { ...b, isPaid, daysUntilDue, status, paidAt }
    }).sort((a, b) => { const o = { overdue: 0, dueSoon: 1, upcoming: 2, paid: 3 }; return o[a.status] - o[b.status] })
  }, [bills, currentMonthStr])

  const totalBills = processedBills.reduce((s, b) => s + b.amount, 0)
  const paidTotal = processedBills.filter(b => b.isPaid).reduce((s, b) => s + b.amount, 0)
  const unpaidTotal = processedBills.filter(b => !b.isPaid).reduce((s, b) => s + b.amount, 0)
  const bankNames = (settings?.banks || []).map(b => b.name)

  async function handleAddBill() {
    if (!name || !amount) { toast.error('Enter name and amount'); return }
    setSaving(true)
    try {
      await addBill(currentUser.uid, { name, amount: Number(amount), dueDay: Number(dueDay) || 1, frequency, bank: bank || bankNames[0] || '', category: 'Bills & Utilities' })
      toast.success('Bill added'); setName(''); setAmount(''); setDueDay(''); setShowForm(false); loadData()
    } catch { toast.error('Failed to add bill') }
    setSaving(false)
  }
  async function handleTogglePaid(bill) {
    try {
      if (bill.isPaid) await markBillUnpaid(bill.id, currentMonthStr)
      else await markBillPaid(bill.id, currentMonthStr, bill.amount)
      loadData()
    } catch { toast.error('Failed to update') }
  }
  async function handleDelete(id) {
    Alert.alert('Delete Bill', 'Delete this bill?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteBill(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Bills & Subscriptions</Text>

      {/* Verse */}
      <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
        <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
      </View>

      {/* Summary */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
        {[[' Total', totalBills, colors.primaryLight, colors.primary],[' Paid', paidTotal, colors.successLight, colors.success],[' Unpaid', unpaidTotal, colors.warningLight, colors.warning]].map(([label, val, bg, col]) => (
          <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: col, fontWeight: '500', marginBottom: 4 }}>{label}</Text>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: col }}>{formatCurrency(val)}</Text>
          </View>
        ))}
      </View>

      {/* Note */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, backgroundColor: colors.surface, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg, borderWidth: 1, borderColor: colors.borderSolid }}>
        <Ionicons name="information-circle-outline" size={16} color={colors.textHint} style={{ marginTop: 1 }} />
        <Text style={{ flex: 1, fontSize: 12, color: colors.textSecondary, lineHeight: 18 }}>
          No need to add <Text style={{ fontWeight: '700' }}>Electricity, Water, Internet,</Text> and <Text style={{ fontWeight: '700' }}>Mobile Load</Text> here — log them in <Text style={{ fontWeight: '700' }}>Quick Add → Bills & Utilities</Text>.
        </Text>
      </View>

      {/* Add form */}
      <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignSelf: 'flex-start', marginBottom: spacing.md }} onPress={() => setShowForm(!showForm)}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>+ Add bill</Text>
      </TouchableOpacity>
      {showForm && (
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>New Bill</Text>
          <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Bill name" placeholderTextColor={colors.textHint} value={name} onChangeText={setName} />
          <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.sm }}>
            <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Amount" placeholderTextColor={colors.textHint} keyboardType="numeric" value={amount} onChangeText={setAmount} />
            <TextInput style={{ width: 90, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Due day" placeholderTextColor={colors.textHint} keyboardType="numeric" value={dueDay} onChangeText={setDueDay} />
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
            {BILL_FREQUENCIES.map(f => <TouchableOpacity key={f} style={{ paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: frequency === f ? colors.primary : colors.borderSolid, backgroundColor: frequency === f ? colors.primary : 'transparent', marginRight: spacing.xs }} onPress={() => setFrequency(f)}><Text style={{ fontSize: 12, fontWeight: '500', color: frequency === f ? '#fff' : colors.textSecondary }}>{f}</Text></TouchableOpacity>)}
          </ScrollView>
          {bankNames.length > 0 && <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
            {bankNames.map(b => <TouchableOpacity key={b} style={{ paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full, borderWidth: 1, borderColor: bank === b ? colors.primary : colors.borderSolid, backgroundColor: bank === b ? colors.primary : 'transparent', marginRight: spacing.xs }} onPress={() => setBank(b)}><Text style={{ fontSize: 12, fontWeight: '500', color: bank === b ? '#fff' : colors.textSecondary }}>{b}</Text></TouchableOpacity>)}
          </ScrollView>}
          <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAddBill} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Add Bill</Text>}</TouchableOpacity>
        </View>
      )}

      {/* Bill list */}
      {processedBills.length === 0
        ? <Text style={{ color: colors.textHint, textAlign: 'center', marginTop: spacing.xl }}>No bills yet. Add your first one above.</Text>
        : processedBills.map(b => {
            const statusKey = STATUS_COLOR[b.status]
            const statusColor = colors[statusKey]
            return (
              <View key={b.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, marginBottom: spacing.sm, padding: spacing.lg }}>
                <View style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
                  <View style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.full, backgroundColor: statusColor + '20', marginRight: spacing.sm }}>
                    <Text style={{ fontSize: 11, fontWeight: '700', color: statusColor }}>{STATUS_LABEL[b.status]}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: font.base, fontWeight: '600', color: colors.textPrimary }}>{b.name}</Text>
                    <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>Day {b.dueDay} · {b.frequency} · {b.bank}</Text>
                    {b.isPaid && b.paidAt && <Text style={{ fontSize: 12, color: colors.success, marginTop: 2 }}>Paid {b.paidAt.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}</Text>}
                  </View>
                  <View style={{ alignItems: 'flex-end', gap: spacing.sm }}>
                    <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(b.amount)}</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}>
                      <TouchableOpacity onPress={() => handleTogglePaid(b)} style={{ width: 24, height: 24, borderRadius: 4, borderWidth: 1.5, borderColor: b.isPaid ? colors.success : colors.borderSolid, backgroundColor: b.isPaid ? colors.success : 'transparent', justifyContent: 'center', alignItems: 'center' }}>
                        {b.isPaid && <Ionicons name="checkmark" size={14} color="#fff" />}
                      </TouchableOpacity>
                      <TouchableOpacity onPress={() => handleDelete(b.id)}><Ionicons name="close" size={16} color={colors.danger} /></TouchableOpacity>
                    </View>
                  </View>
                </View>
              </View>
            )
          })
      }
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
