import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getInvestments, addInvestment, updateInvestment, deleteInvestment } from '../firebase/investments'
import { formatCurrency } from '../utils/formatCurrency'
import { INVESTMENT_TYPES } from '../utils/categories'
import { PAGE_VERSES } from '../utils/verses'
import { radius, spacing, font } from '../theme'

export default function Investments() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [investments, setInvestments] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [type, setType] = useState('')
  const [platform, setPlatform] = useState('')
  const [amountInvested, setAmountInvested] = useState('')
  const [currentValue, setCurrentValue] = useState('')
  const [editValues, setEditValues] = useState({})
  const [saving, setSaving] = useState(false)
  const verse = PAGE_VERSES.investments

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try { setInvestments(await getInvestments(currentUser.uid)) } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const totals = useMemo(() => {
    const invested = investments.reduce((s, i) => s + (i.amountInvested || 0), 0)
    const current = investments.reduce((s, i) => s + (i.currentValue || 0), 0)
    const gainLoss = current - invested
    const gainPct = invested > 0 ? (gainLoss / invested) * 100 : 0
    return { invested, current, gainLoss, gainPct }
  }, [investments])

  async function handleAdd() {
    if (!name || !amountInvested) { toast.error('Enter name and amount'); return }
    setSaving(true)
    try {
      await addInvestment(currentUser.uid, { name, type, platform, amountInvested: Number(amountInvested), currentValue: Number(currentValue) || Number(amountInvested), dateStarted: new Date().toISOString() })
      toast.success('Investment added'); setName(''); setType(''); setPlatform(''); setAmountInvested(''); setCurrentValue(''); setShowForm(false); loadData()
    } catch { toast.error('Failed to add') }
    setSaving(false)
  }
  async function handleUpdateValue(id, val) {
    try { await updateInvestment(id, { currentValue: Number(val) }); setEditValues(prev => ({ ...prev, [id]: '' })); toast.success('Updated'); loadData() }
    catch { toast.error('Failed to update') }
  }
  async function handleDelete(id) {
    Alert.alert('Delete Investment', 'Delete this investment?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteInvestment(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
      <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Investments</Text>

      <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
        <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
        <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
      </View>

      {/* Summary */}
      <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.lg }}>
        {[['Invested', totals.invested, colors.primaryLight, colors.primary],['Current', totals.current, colors.primaryLight, colors.primary]].map(([label, val, bg, col]) => (
          <View key={label} style={{ flex: 1, backgroundColor: bg, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
            <Text style={{ fontSize: 11, color: col, marginBottom: 4 }}>{label}</Text>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: col }}>{formatCurrency(val)}</Text>
          </View>
        ))}
        <View style={{ flex: 1, backgroundColor: totals.gainLoss >= 0 ? colors.successLight : colors.dangerLight, borderRadius: radius.md, padding: spacing.md, alignItems: 'center' }}>
          <Text style={{ fontSize: 11, color: totals.gainLoss >= 0 ? colors.success : colors.danger, marginBottom: 4 }}>Gain/Loss</Text>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: totals.gainLoss >= 0 ? colors.success : colors.danger }}>{totals.gainLoss >= 0 ? '+' : ''}{formatCurrency(totals.gainLoss)}</Text>
          <Text style={{ fontSize: 11, color: totals.gainLoss >= 0 ? colors.success : colors.danger }}>({totals.gainPct.toFixed(1)}%)</Text>
        </View>
      </View>

      <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignSelf: 'flex-start', marginBottom: spacing.md }} onPress={() => setShowForm(!showForm)}>
        <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>+ Add investment</Text>
      </TouchableOpacity>

      {showForm && (
        <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>New Investment</Text>
          {[['Name','default',name,setName],['Platform (optional)','default',platform,setPlatform],['Amount invested','numeric',amountInvested,setAmountInvested],['Current value (optional)','numeric',currentValue,setCurrentValue]].map(([ph, kt, val, setter]) => (
            <TextInput key={ph} style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder={ph} placeholderTextColor={colors.textHint} keyboardType={kt} value={val} onChangeText={setter} />
          ))}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
            {INVESTMENT_TYPES.map(t => <TouchableOpacity key={t} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: type === t ? colors.primary : colors.borderSolid, backgroundColor: type === t ? colors.primary : 'transparent' }} onPress={() => setType(t)}><Text style={{ fontSize: 12, color: type === t ? '#fff' : colors.textSecondary }}>{t}</Text></TouchableOpacity>)}
          </ScrollView>
          <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAdd} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Add Investment</Text>}</TouchableOpacity>
        </View>
      )}

      {investments.length === 0
        ? <Text style={{ color: colors.textHint, textAlign: 'center', marginTop: spacing.xl }}>No investments yet. Add your first one above.</Text>
        : investments.map(inv => {
            const gl = (inv.currentValue || 0) - (inv.amountInvested || 0)
            const glPct = inv.amountInvested > 0 ? (gl / inv.amountInvested) * 100 : 0
            return (
              <View key={inv.id} style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.sm }}>
                  <View style={{ flex: 1 }}>
                    <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{inv.name}</Text>
                    {!!inv.type && <View style={{ paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full, backgroundColor: colors.primaryLight, alignSelf: 'flex-start', marginTop: 4 }}><Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600' }}>{inv.type}</Text></View>}
                    {!!inv.platform && <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>{inv.platform}</Text>}
                  </View>
                  <TouchableOpacity onPress={() => handleDelete(inv.id)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
                </View>
                <View style={{ flexDirection: 'row', gap: spacing.xl, marginBottom: spacing.sm }}>
                  <View><Text style={{ fontSize: 11, color: colors.textHint }}>Invested</Text><Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(inv.amountInvested)}</Text></View>
                  <View><Text style={{ fontSize: 11, color: colors.textHint }}>Current</Text><Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(inv.currentValue)}</Text></View>
                  <View><Text style={{ fontSize: 11, color: colors.textHint }}>Gain/Loss</Text><Text style={{ fontSize: font.base, fontWeight: '700', color: gl >= 0 ? colors.success : colors.danger }}>{gl >= 0 ? '+' : ''}{formatCurrency(gl)} ({glPct.toFixed(1)}%)</Text></View>
                </View>
                <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                  <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 6, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="Update current value" placeholderTextColor={colors.textHint} keyboardType="numeric" value={editValues[inv.id] || ''} onChangeText={v => setEditValues(prev => ({ ...prev, [inv.id]: v }))} />
                  <TouchableOpacity style={{ backgroundColor: colors.primary, paddingHorizontal: spacing.md, borderRadius: radius.md, justifyContent: 'center', opacity: !editValues[inv.id] ? 0.4 : 1 }} onPress={() => handleUpdateValue(inv.id, editValues[inv.id])} disabled={!editValues[inv.id]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>Update</Text></TouchableOpacity>
                </View>
              </View>
            )
          })
      }
      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
