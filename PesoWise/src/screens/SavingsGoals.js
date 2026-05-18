import { useState, useEffect, useMemo } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Alert, ActivityIndicator, RefreshControl, Modal } from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getSavingsGoals, addSavingsGoal, updateSavingsGoal, deleteSavingsGoal } from '../firebase/savingsGoals'
import { getUserSettings } from '../firebase/settings'
import { getTransactions } from '../firebase/transactions'
import { getTransfers } from '../firebase/transfers'
import { calculateBankBalance } from '../engine/bankBalance'
import { formatCurrency } from '../utils/formatCurrency'
import { formatDate } from '../utils/dateHelpers'
import { getSavingsVerse } from '../utils/verses'
import { radius, spacing, font } from '../theme'

export default function SavingsGoals() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()
  const [goals, setGoals] = useState([])
  const [settings, setSettings] = useState(null)
  const [transactions, setTransactions] = useState([])
  const [transfers, setTransfers] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [showForm, setShowForm] = useState(false)
  const [name, setName] = useState('')
  const [targetAmount, setTargetAmount] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [savedAmount, setSavedAmount] = useState('')
  const [goalBank, setGoalBank] = useState('')
  const [linkedBank, setLinkedBank] = useState(false)
  const [efBank, setEfBank] = useState('')
  const [efLinked, setEfLinked] = useState(false)
  const [efModalGoal, setEfModalGoal] = useState(null)
  const [updateAmounts, setUpdateAmounts] = useState({})
  const [saving, setSaving] = useState(false)
  const verse = getSavingsVerse()

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return; setLoading(true)
    try {
      const [g, s, txns, xfers] = await Promise.all([getSavingsGoals(currentUser.uid), getUserSettings(currentUser.uid), getTransactions(currentUser.uid), getTransfers(currentUser.uid)])
      setGoals(g); setSettings(s); setTransactions(txns); setTransfers(xfers)
    } catch (err) { console.error(err) }
    setLoading(false)
  }
  async function handleRefresh() { setRefreshing(true); await loadData(); setRefreshing(false) }

  const bankNames = (settings?.banks || []).map(b => b.name)
  const bankBalanceMap = useMemo(() => {
    const banks = settings?.banks || []; const map = {}
    banks.forEach(b => { map[b.name] = calculateBankBalance(b.name, b.openingBalance, transactions, transfers) })
    return map
  }, [settings, transactions, transfers])

  function getEffectiveSaved(goal) {
    if (goal.linkedBank && goal.bank && bankBalanceMap[goal.bank] !== undefined) return Math.max(0, bankBalanceMap[goal.bank])
    return goal.savedAmount || 0
  }

  const suggestedEFTarget = useMemo(() => {
    if (!transactions.length) return 0
    const now = new Date(); let total = 0; let months = 0
    for (let i = 0; i < 3; i++) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
      const months2 = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']
      const monthStr = months2[d.getMonth()] + '-' + d.getFullYear()
      const spent = transactions.filter(t => { if (t.isIncome) return false; const td = t.date?.toDate ? t.date.toDate() : new Date(t.date); return months2[td.getMonth()] + '-' + td.getFullYear() === monthStr }).reduce((s, t) => s + t.amount, 0)
      if (spent > 0) { total += spent; months++ }
    }
    return months ? Math.ceil((total / months) * 3) : 0
  }, [transactions])

  const hasEmergencyFund = goals.some(g => g.name?.toLowerCase().includes('emergency'))

  async function handleAdd() {
    if (!name) { toast.error('Enter a goal name'); return }
    setSaving(true)
    try {
      await addSavingsGoal(currentUser.uid, { name, targetAmount: targetAmount ? Number(targetAmount) : null, targetDate: targetDate || null, savedAmount: Number(savedAmount) || 0, bank: goalBank || bankNames[0] || '', linkedBank: linkedBank && !!goalBank })
      toast.success('Goal added'); setName(''); setTargetAmount(''); setTargetDate(''); setSavedAmount(''); setLinkedBank(false); setShowForm(false); loadData()
    } catch { toast.error('Failed to add goal') }
    setSaving(false)
  }
  async function handleCreateEF() {
    setSaving(true)
    try { await addSavingsGoal(currentUser.uid, { name: 'Emergency Fund', targetAmount: null, targetDate: null, savedAmount: 0, bank: efBank || '', linkedBank: efLinked && !!efBank }); toast.success('Emergency Fund created'); setEfBank(''); setEfLinked(false); loadData() }
    catch { toast.error('Failed to create') }
    setSaving(false)
  }
  async function handleUpdateSaved(goalId, newAmount) {
    try { await updateSavingsGoal(goalId, { savedAmount: Number(newAmount) }); setUpdateAmounts(prev => ({ ...prev, [goalId]: '' })); toast.success('Updated'); loadData() }
    catch { toast.error('Failed to update') }
  }
  async function handleDelete(id) {
    Alert.alert('Delete Goal', 'Delete this savings goal?', [{ text: 'Cancel', style: 'cancel' }, { text: 'Delete', style: 'destructive', onPress: async () => { try { await deleteSavingsGoal(id); loadData(); toast.success('Deleted') } catch { toast.error('Failed') } } }])
  }

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  return (
    <>
      <ScrollView style={{ flex: 1, backgroundColor: colors.background }} contentContainerStyle={{ padding: spacing.lg, paddingTop: 60 }} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />} showsVerticalScrollIndicator={false}>
        <Text style={{ fontSize: font.xxl, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.lg }}>Savings Goals</Text>

        <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
          <Text style={{ fontSize: font.sm, color: colors.primaryDark, fontStyle: 'italic' }}>"{verse.quote}"</Text>
          <Text style={{ fontSize: 11, color: colors.primary, fontWeight: '600', marginTop: 4 }}>— {verse.reference}</Text>
        </View>

        {/* EF Banner */}
        {!hasEmergencyFund && (
          <View style={{ backgroundColor: colors.warningLight, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.warning + '40', padding: spacing.lg, marginBottom: spacing.lg }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.warning, marginBottom: spacing.xs }}>🛡️ No Emergency Fund yet</Text>
            <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.md }}>Aim for 3 months of expenses.{suggestedEFTarget > 0 ? ` Suggested: ${formatCurrency(suggestedEFTarget)}` : ''}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
              {bankNames.map(b => <TouchableOpacity key={b} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: efBank === b ? colors.primary : colors.borderSolid, backgroundColor: efBank === b ? colors.primary : 'transparent' }} onPress={() => setEfBank(b)}><Text style={{ fontSize: 12, color: efBank === b ? '#fff' : colors.textSecondary }}>{b}</Text></TouchableOpacity>)}
            </ScrollView>
            {!!efBank && (
              <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.sm }} onPress={() => setEfLinked(p => !p)}>
                <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: efLinked ? colors.primary : colors.borderSolid, backgroundColor: efLinked ? colors.primary : 'transparent', justifyContent: 'center', alignItems: 'center' }}>
                  {efLinked && <Ionicons name="checkmark" size={11} color="#fff" />}
                </View>
                <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>Auto-sync balance</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={{ backgroundColor: colors.warning, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleCreateEF} disabled={saving}>
              <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>Create Emergency Fund</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Add goal button */}
        <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, paddingHorizontal: spacing.lg, borderRadius: radius.md, alignSelf: 'flex-start', marginBottom: spacing.md }} onPress={() => setShowForm(!showForm)}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>+ Add goal</Text>
        </TouchableOpacity>

        {showForm && (
          <View style={{ backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.borderSolid, padding: spacing.lg, marginBottom: spacing.lg }}>
            <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.md }}>New Savings Goal</Text>
            {[['Goal name','text',name,setName],['Target amount (optional)','numeric',targetAmount,setTargetAmount],['Target date (YYYY-MM-DD, optional)','default',targetDate,setTargetDate]].map(([ph, kbType, val, setter]) => (
              <TextInput key={ph} style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder={ph} placeholderTextColor={colors.textHint} keyboardType={kbType} value={val} onChangeText={setter} />
            ))}
            {!linkedBank && <TextInput style={{ borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background, marginBottom: spacing.sm }} placeholder="Already saved" placeholderTextColor={colors.textHint} keyboardType="numeric" value={savedAmount} onChangeText={setSavedAmount} />}
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.sm }}>
              {['(none)', ...bankNames].map(b => <TouchableOpacity key={b} style={{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4, borderColor: goalBank === (b === '(none)' ? '' : b) ? colors.primary : colors.borderSolid, backgroundColor: goalBank === (b === '(none)' ? '' : b) ? colors.primary : 'transparent' }} onPress={() => { setGoalBank(b === '(none)' ? '' : b); setLinkedBank(false) }}><Text style={{ fontSize: 12, color: goalBank === (b === '(none)' ? '' : b) ? '#fff' : colors.textSecondary }}>{b}</Text></TouchableOpacity>)}
            </ScrollView>
            {!!goalBank && (
              <TouchableOpacity style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.md }} onPress={() => setLinkedBank(p => !p)}>
                <View style={{ width: 18, height: 18, borderRadius: 4, borderWidth: 1.5, borderColor: linkedBank ? colors.primary : colors.borderSolid, backgroundColor: linkedBank ? colors.primary : 'transparent', justifyContent: 'center', alignItems: 'center' }}>{linkedBank && <Ionicons name="checkmark" size={11} color="#fff" />}</View>
                <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>Link to bank balance (auto-sync)</Text>
              </TouchableOpacity>
            )}
            <TouchableOpacity style={{ backgroundColor: colors.primary, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', opacity: saving ? 0.7 : 1 }} onPress={handleAdd} disabled={saving}>{saving ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '700' }}>Add Goal</Text>}</TouchableOpacity>
          </View>
        )}

        {/* Goals */}
        {goals.length === 0
          ? <View style={{ alignItems: 'center', paddingTop: spacing.xl }}><Text style={{ fontSize: 32, marginBottom: spacing.md }}>🎯</Text><Text style={{ color: colors.textHint, textAlign: 'center' }}>No savings goals yet. Create your Emergency Fund above or add a custom goal.</Text></View>
          : goals.map(g => {
              const effectiveSaved = getEffectiveSaved(g)
              const hasTarget = g.targetAmount > 0
              const isEF = g.name?.toLowerCase().includes('emergency')
              const pct = hasTarget ? Math.min(effectiveSaved / g.targetAmount, 1) : isEF && suggestedEFTarget > 0 ? Math.min(effectiveSaved / suggestedEFTarget, 1) : null
              const barColor = pct === null ? colors.primary : pct >= 1 ? colors.success : pct >= 0.5 ? colors.warning : colors.danger
              return (
                <TouchableOpacity key={g.id} activeOpacity={isEF ? 0.8 : 1} onPress={isEF ? () => setEfModalGoal({ g, effectiveSaved }) : undefined} style={{ backgroundColor: isEF ? colors.primaryLight : colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: isEF ? colors.primary + '40' : colors.borderSolid, padding: spacing.lg, marginBottom: spacing.md }}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.md }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: font.base, fontWeight: '700', color: colors.textPrimary }}>{isEF ? '🛡️ ' : ''}{g.name}</Text>
                      {!!g.bank && <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>{g.bank}{g.linkedBank ? ' (linked)' : ''}</Text>}
                    </View>
                    <View style={{ flexDirection: 'row', gap: spacing.sm }}>
                      {g.bank && (g.linkedBank
                        ? <TouchableOpacity onPress={async () => { await updateSavingsGoal(g.id, { linkedBank: false }); toast.success('Unlinked'); loadData() }}><Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600' }}>Unlink</Text></TouchableOpacity>
                        : <TouchableOpacity onPress={async () => { await updateSavingsGoal(g.id, { linkedBank: true }); toast.success('Linked'); loadData() }}><Text style={{ fontSize: 12, color: colors.primary, fontWeight: '600' }}>Link</Text></TouchableOpacity>
                      )}
                      <TouchableOpacity onPress={() => handleDelete(g.id)}><Text style={{ fontSize: 12, color: colors.danger, fontWeight: '600' }}>Delete</Text></TouchableOpacity>
                    </View>
                  </View>
                  {pct !== null && (
                    <View style={{ height: 8, backgroundColor: colors.borderSolid, borderRadius: 4, overflow: 'hidden', marginBottom: spacing.sm }}>
                      <View style={{ height: 8, backgroundColor: barColor, width: `${pct * 100}%`, borderRadius: 4 }} />
                    </View>
                  )}
                  <Text style={{ fontSize: font.sm, color: colors.textPrimary, fontWeight: '600' }}>{formatCurrency(effectiveSaved)} saved{hasTarget ? <Text style={{ color: colors.textSecondary, fontWeight: '400' }}> of {formatCurrency(g.targetAmount)}</Text> : ''}{isEF && !hasTarget && suggestedEFTarget > 0 ? <Text style={{ color: colors.textHint, fontWeight: '400' }}> · suggested {formatCurrency(suggestedEFTarget)}</Text> : ''}</Text>
                  {g.linkedBank && <Text style={{ fontSize: 12, color: colors.primary, marginTop: 4 }}>Auto-synced from {g.bank} balance</Text>}
                  {!!g.targetDate && <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 4 }}>Deadline: {formatDate(g.targetDate)}</Text>}
                  {!g.linkedBank && (
                    <View style={{ flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md }}>
                      <TextInput style={{ flex: 1, borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: 6, fontSize: font.sm, color: colors.textPrimary, backgroundColor: colors.background }} placeholder="New saved amount" placeholderTextColor={colors.textHint} keyboardType="numeric" value={updateAmounts[g.id] || ''} onChangeText={v => setUpdateAmounts(prev => ({ ...prev, [g.id]: v }))} />
                      <TouchableOpacity style={{ backgroundColor: colors.primary, paddingHorizontal: spacing.md, borderRadius: radius.md, justifyContent: 'center', opacity: !updateAmounts[g.id] ? 0.4 : 1 }} onPress={() => handleUpdateSaved(g.id, updateAmounts[g.id])} disabled={!updateAmounts[g.id]}><Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>Update</Text></TouchableOpacity>
                    </View>
                  )}
                </TouchableOpacity>
              )
            })
        }
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* EF Modal */}
      <Modal visible={!!efModalGoal} animationType="slide" transparent onRequestClose={() => setEfModalGoal(null)}>
        <View style={{ flex: 1, justifyContent: 'flex-end' }}>
          <TouchableOpacity style={{ ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' }} onPress={() => setEfModalGoal(null)} />
          {efModalGoal && (() => {
            const { g, effectiveSaved } = efModalGoal
            const target = suggestedEFTarget || 0; const target6 = target * 2
            const avgMonthly = target / 3
            const pct = target > 0 ? Math.min(100, (effectiveSaved / target) * 100) : 0
            const monthsCovered = avgMonthly > 0 ? effectiveSaved / avgMonthly : 0
            const barColor = monthsCovered >= 3 ? colors.success : monthsCovered >= 1 ? colors.warning : colors.danger
            return (
              <View style={{ backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl, maxHeight: '85%' }}>
                <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg }} />
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.md }}>
                  <Text style={{ fontSize: font.lg, fontWeight: '700', color: colors.textPrimary }}>🛡️ {g.name}</Text>
                  <TouchableOpacity onPress={() => setEfModalGoal(null)}><Ionicons name="close" size={22} color={colors.textHint} /></TouchableOpacity>
                </View>
                <ScrollView showsVerticalScrollIndicator={false}>
                  <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.lg }}>An emergency fund covers 3–6 months of expenses so you're protected without going into debt.</Text>
                  <View style={{ backgroundColor: colors.primaryLight, borderRadius: radius.md, padding: spacing.md, marginBottom: spacing.lg }}>
                    <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.sm }}>How the suggested target was calculated</Text>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>Avg monthly expenses (3 mo.)</Text>
                      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(avgMonthly)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 4 }}>
                      <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>× 3 months (Minimum)</Text>
                      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(target)}</Text>
                    </View>
                    <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                      <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>× 6 months (Ideal)</Text>
                      <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(target6)}</Text>
                    </View>
                  </View>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: spacing.sm }}>
                    <Text style={{ fontSize: font.sm, fontWeight: '600', color: colors.textSecondary }}>Your progress</Text>
                    <Text style={{ fontSize: font.sm, fontWeight: '700', color: colors.textPrimary }}>{formatCurrency(effectiveSaved)} / {formatCurrency(target)}</Text>
                  </View>
                  <View style={{ height: 12, backgroundColor: colors.borderSolid, borderRadius: 6, overflow: 'hidden', marginBottom: spacing.xs }}>
                    <View style={{ height: 12, backgroundColor: barColor, width: `${pct}%`, borderRadius: 6 }} />
                  </View>
                  <Text style={{ fontSize: font.sm, fontWeight: '700', color: barColor, marginTop: spacing.sm }}>
                    {avgMonthly > 0 ? `Covers ${monthsCovered.toFixed(1)} month${monthsCovered !== 1 ? 's' : ''} of expenses` : 'No expense data yet'}
                  </Text>
                  {g.linkedBank && g.bank && <Text style={{ fontSize: font.sm, color: colors.primary, marginTop: spacing.md }}>Auto-synced from {g.bank} balance</Text>}
                </ScrollView>
              </View>
            )
          })()}
        </View>
      </Modal>
    </>
  )
}
