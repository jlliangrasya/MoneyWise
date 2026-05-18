import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, Switch, StyleSheet, Alert, ActivityIndicator } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { useAuth } from '../contexts/AuthContext'
import { usePin } from '../contexts/PinContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getUserSettings, updateUserSettings } from '../firebase/settings'
import { getBudgets, addBudget, updateBudget, deleteBudget } from '../firebase/budgets'
import { clearPin } from '../utils/hashPin'
import { formatCurrency } from '../utils/formatCurrency'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../utils/categories'
import { radius, spacing, font } from '../theme'

export default function Settings() {
  const { colors, isDark, toggleTheme } = useTheme()
  const { currentUser, logout, updateDisplayName, isAdmin } = useAuth()
  const { resetPinVerified } = usePin()
  const toast = useToast()
  const router = useRouter()

  const [settings, setSettings] = useState(null)
  const [loading, setLoading] = useState(true)
  const [budgets, setBudgets] = useState([])
  const [newBankName, setNewBankName] = useState('')
  const [newExpCat, setNewExpCat] = useState('')
  const [newIncCat, setNewIncCat] = useState('')
  const [lowAlert, setLowAlert] = useState('')
  const [newBudgetCat, setNewBudgetCat] = useState('')
  const [newBudgetLimit, setNewBudgetLimit] = useState('')
  const [newAllocLabel, setNewAllocLabel] = useState('')
  const [newAllocPct, setNewAllocPct] = useState('')
  const [editingName, setEditingName] = useState(false)
  const [newName, setNewName] = useState('')
  const [budgetLimits, setBudgetLimits] = useState({})

  useEffect(() => { loadData() }, [currentUser])
  async function loadData() {
    if (!currentUser) return
    setLoading(true)
    try {
      const [s, b] = await Promise.all([getUserSettings(currentUser.uid), getBudgets(currentUser.uid)])
      setSettings(s); setBudgets(b || [])
      setLowAlert(String(s?.lowBalanceAlert || 1000))
      const lims = {}; (b || []).forEach(bgt => { lims[bgt.id] = String(bgt.monthlyLimit) }); setBudgetLimits(lims)
    } catch (err) { console.error(err) }
    setLoading(false)
  }

  async function handleSignOut() { resetPinVerified(); await logout(); router.replace('/(auth)/login') }
  async function handleSignOutClearPin() {
    if (currentUser) await clearPin(currentUser.uid)
    await AsyncStorage.removeItem('pesowise_lastActive')
    resetPinVerified(); await logout(); router.replace('/(auth)/login')
  }
  async function addBank() {
    if (!newBankName.trim() || !settings) return
    const banks = [...(settings.banks || []), { name: newBankName.trim(), openingBalance: 0, color: '#4A7C6F' }]
    await updateUserSettings(currentUser.uid, { banks }); setNewBankName(''); toast.success('Bank added'); loadData()
  }
  async function removeBank(name) {
    Alert.alert('Remove Bank', `Remove "${name}"?`, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: async () => {
      const banks = (settings.banks || []).filter(b => b.name !== name)
      await updateUserSettings(currentUser.uid, { banks }); toast.success('Removed'); loadData()
    }}])
  }
  async function addCustomExpCat() {
    if (!newExpCat.trim() || !settings) return
    const cats = [...(settings.customExpenseCategories || []), newExpCat.trim()]
    await updateUserSettings(currentUser.uid, { customExpenseCategories: cats }); setNewExpCat(''); toast.success('Added'); loadData()
  }
  async function addCustomIncCat() {
    if (!newIncCat.trim() || !settings) return
    const cats = [...(settings.customIncomeCategories || []), newIncCat.trim()]
    await updateUserSettings(currentUser.uid, { customIncomeCategories: cats }); setNewIncCat(''); toast.success('Added'); loadData()
  }
  async function updateLowAlert() {
    await updateUserSettings(currentUser.uid, { lowBalanceAlert: Number(lowAlert) || 1000 }); toast.success('Updated')
  }
  async function handleUpdateName() {
    if (!newName.trim()) return
    try { await updateDisplayName(newName.trim()); toast.success('Name updated'); setEditingName(false) }
    catch { toast.error('Failed to update name') }
  }
  async function handleUpdateBudgetLimit(id, value) {
    const limit = Number(value); if (!limit || limit <= 0) return
    await updateBudget(id, { monthlyLimit: limit }); loadData()
  }
  async function handleDeleteBudget(id) { await deleteBudget(id); toast.success('Budget removed'); loadData() }
  async function handleAddBudget() {
    if (!newBudgetCat || !newBudgetLimit) return
    const limit = Number(newBudgetLimit); if (!limit || limit <= 0) return
    const existing = budgets.find(b => b.category === newBudgetCat)
    if (existing) await updateBudget(existing.id, { monthlyLimit: limit })
    else await addBudget(currentUser.uid, { category: newBudgetCat, monthlyLimit: limit })
    setNewBudgetCat(''); setNewBudgetLimit(''); toast.success('Budget saved'); loadData()
  }
  function getAllocations() {
    return settings?.incomeAllocation || [
      { label: 'Savings', percentage: settings?.savingsPercentage || 0 },
      { label: 'Daily Expenses', percentage: 0 },
      { label: 'Bills', percentage: 0 },
    ]
  }
  async function handleAllocationBlur(index, value) {
    const allocs = getAllocations().map((a, i) => i === index ? { ...a, percentage: Math.min(100, Math.max(0, Number(value) || 0)) } : a)
    await updateUserSettings(currentUser.uid, { incomeAllocation: allocs }); setSettings(prev => ({ ...prev, incomeAllocation: allocs })); toast.success('Updated')
  }
  async function handleDeleteAllocation(index) {
    const allocs = getAllocations().filter((_, i) => i !== index)
    setSettings(prev => ({ ...prev, incomeAllocation: allocs })); await updateUserSettings(currentUser.uid, { incomeAllocation: allocs }); toast.success('Removed')
  }
  async function handleAddAllocation() {
    if (!newAllocLabel.trim()) return
    const pct = Math.min(100, Math.max(0, Number(newAllocPct) || 0))
    const allocs = [...getAllocations(), { label: newAllocLabel.trim(), percentage: pct }]
    setSettings(prev => ({ ...prev, incomeAllocation: allocs })); await updateUserSettings(currentUser.uid, { incomeAllocation: allocs }); setNewAllocLabel(''); setNewAllocPct(''); toast.success('Added')
  }
  async function handleToggle(field) {
    const next = !settings?.[field]
    await updateUserSettings(currentUser.uid, { [field]: next }); toast.success(next ? 'Enabled' : 'Disabled'); loadData()
  }
  function handleChangePin() { if (currentUser) clearPin(currentUser.uid); router.push('/pin-setup') }

  const S = (c) => StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.background },
    content: { padding: spacing.lg, paddingTop: 60 },
    title: { fontSize: font.xxl, fontWeight: '700', color: c.textPrimary, marginBottom: spacing.xl },
    section: { backgroundColor: c.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: c.borderSolid, marginBottom: spacing.lg, overflow: 'hidden' },
    sectionTitle: { fontSize: 12, fontWeight: '700', color: c.textHint, textTransform: 'uppercase', letterSpacing: 0.8, padding: spacing.lg, paddingBottom: spacing.sm },
    row: { flexDirection: 'row', alignItems: 'center', padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSolid },
    rowLabel: { flex: 1, fontSize: font.base, fontWeight: '500', color: c.textPrimary },
    rowValue: { fontSize: font.sm, color: c.textSecondary },
    inp: { borderWidth: 1, borderRadius: radius.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, fontSize: font.sm, color: c.textPrimary, borderColor: c.borderSolid, backgroundColor: c.background, flex: 1 },
    addRow: { flexDirection: 'row', gap: spacing.sm, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSolid },
    addBtn: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: radius.md, backgroundColor: c.primary },
    addBtnText: { color: '#fff', fontWeight: '700', fontSize: font.sm },
    bankRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSolid },
    catTag: { paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.full, backgroundColor: c.primaryLight, marginRight: 4, marginBottom: 4 },
    catTagText: { fontSize: 12, color: c.primary, fontWeight: '500' },
    catWrap: { flexDirection: 'row', flexWrap: 'wrap', padding: spacing.lg, paddingTop: 0, paddingBottom: spacing.md },
    budgetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSolid },
    allocRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.lg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.borderSolid },
    dangerSection: { backgroundColor: c.dangerLight, borderRadius: radius.lg, borderWidth: 1, borderColor: c.danger + '40', padding: spacing.lg, marginBottom: spacing.lg },
    dangerTitle: { fontSize: font.base, fontWeight: '700', color: c.danger, marginBottom: spacing.xs },
    dangerBtn: { backgroundColor: c.danger, paddingVertical: 12, borderRadius: radius.md, alignItems: 'center', marginTop: spacing.md },
  })

  if (loading) return <View style={{ flex: 1, backgroundColor: colors.background, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>

  const s = S(colors)
  const allocs = getAllocations()
  const totalAlloc = allocs.reduce((sum, a) => sum + (a.percentage || 0), 0)

  return (
    <ScrollView style={s.screen} contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
      <Text style={s.title}>Settings</Text>

      {/* Appearance */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Appearance</Text>
        <View style={s.row}>
          <Text style={s.rowLabel}>Dark Mode</Text>
          <Switch value={isDark} onValueChange={toggleTheme} trackColor={{ false: colors.borderSolid, true: colors.primary }} thumbColor="#fff" />
        </View>
      </View>

      {/* Account */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Account</Text>
        {editingName
          ? <View style={[s.row, { gap: spacing.sm }]}>
              <TextInput style={s.inp} value={newName} onChangeText={setNewName} autoFocus />
              <TouchableOpacity style={s.addBtn} onPress={handleUpdateName}><Text style={s.addBtnText}>Save</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => setEditingName(false)}><Text style={{ color: colors.textHint, fontSize: font.sm }}>Cancel</Text></TouchableOpacity>
            </View>
          : <View style={s.row}>
              <Text style={s.rowLabel}>Name</Text>
              <Text style={s.rowValue}>{currentUser?.displayName || 'Not set'}</Text>
              <TouchableOpacity onPress={() => { setNewName(currentUser?.displayName || ''); setEditingName(true) }} style={{ marginLeft: spacing.sm }}><Text style={{ fontSize: font.sm, color: colors.primary, fontWeight: '600' }}>Edit</Text></TouchableOpacity>
            </View>
        }
        <View style={s.row}><Text style={s.rowLabel}>Email</Text><Text style={s.rowValue} numberOfLines={1}>{currentUser?.email}</Text></View>
        <TouchableOpacity style={s.row} onPress={handleChangePin}><Text style={[s.rowLabel, { color: colors.primary }]}>Change PIN</Text><Ionicons name="chevron-forward" size={16} color={colors.textHint} /></TouchableOpacity>
        {isAdmin && <TouchableOpacity style={s.row} onPress={() => router.push('/admin')}><Text style={[s.rowLabel, { color: colors.primary }]}>Admin Panel</Text><Ionicons name="chevron-forward" size={16} color={colors.textHint} /></TouchableOpacity>}
        <TouchableOpacity style={s.row} onPress={handleSignOut}><Text style={[s.rowLabel, { color: colors.danger }]}>Sign out</Text></TouchableOpacity>
      </View>

      {/* Banks */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Banks</Text>
        {(settings?.banks || []).map((b, i) => (
          <View key={b.name} style={s.bankRow}>
            <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: b.color || colors.primary }} />
            <Text style={{ flex: 1, fontSize: font.sm, color: colors.textPrimary, fontWeight: '500' }}>{b.name}</Text>
            <Text style={{ fontSize: font.sm, color: colors.textHint }}>Opening: {formatCurrency(b.openingBalance || 0)}</Text>
            <TouchableOpacity onPress={() => removeBank(b.name)}><Ionicons name="trash-outline" size={16} color={colors.danger} /></TouchableOpacity>
          </View>
        ))}
        <View style={s.addRow}>
          <TextInput style={s.inp} placeholder="New bank name" placeholderTextColor={colors.textHint} value={newBankName} onChangeText={setNewBankName} />
          <TouchableOpacity style={s.addBtn} onPress={addBank}><Text style={s.addBtnText}>Add</Text></TouchableOpacity>
        </View>
      </View>

      {/* Categories */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Expense Categories</Text>
        <View style={s.catWrap}>
          {EXPENSE_CATEGORIES.map(c => <View key={c} style={s.catTag}><Text style={s.catTagText}>{c}</Text></View>)}
          {(settings?.customExpenseCategories || []).map(c => <View key={c} style={s.catTag}><Text style={s.catTagText}>{c} ✓</Text></View>)}
        </View>
        <View style={s.addRow}>
          <TextInput style={s.inp} placeholder="Add custom expense category" placeholderTextColor={colors.textHint} value={newExpCat} onChangeText={setNewExpCat} />
          <TouchableOpacity style={s.addBtn} onPress={addCustomExpCat}><Text style={s.addBtnText}>Add</Text></TouchableOpacity>
        </View>
        <Text style={[s.sectionTitle, { paddingTop: 0 }]}>Income Categories</Text>
        <View style={s.catWrap}>
          {INCOME_CATEGORIES.map(c => <View key={c} style={[s.catTag, { backgroundColor: colors.successLight }]}><Text style={[s.catTagText, { color: colors.success }]}>{c}</Text></View>)}
          {(settings?.customIncomeCategories || []).map(c => <View key={c} style={[s.catTag, { backgroundColor: colors.successLight }]}><Text style={[s.catTagText, { color: colors.success }]}>{c} ✓</Text></View>)}
        </View>
        <View style={s.addRow}>
          <TextInput style={s.inp} placeholder="Add custom income category" placeholderTextColor={colors.textHint} value={newIncCat} onChangeText={setNewIncCat} />
          <TouchableOpacity style={s.addBtn} onPress={addCustomIncCat}><Text style={s.addBtnText}>Add</Text></TouchableOpacity>
        </View>
      </View>

      {/* Monthly Budgets */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Monthly Budgets</Text>
        {budgets.length === 0 && <Text style={{ fontSize: font.sm, color: colors.textHint, padding: spacing.lg, paddingTop: 0 }}>No budgets set yet.</Text>}
        {budgets.map(b => (
          <View key={b.id} style={s.budgetRow}>
            <Text style={{ flex: 1, fontSize: font.sm, color: colors.textPrimary, fontWeight: '500' }}>{b.category}</Text>
            <TextInput style={{ width: 80, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: font.sm, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.background, textAlign: 'right' }} defaultValue={String(b.monthlyLimit)} onBlur={e => handleUpdateBudgetLimit(b.id, e.nativeEvent.text)} keyboardType="numeric" />
            <TouchableOpacity onPress={() => handleDeleteBudget(b.id)}><Ionicons name="close-circle-outline" size={18} color={colors.danger} /></TouchableOpacity>
          </View>
        ))}
        <View style={[s.addRow, { flexWrap: 'wrap', gap: spacing.sm }]}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            {[...EXPENSE_CATEGORIES, ...(settings?.customExpenseCategories || [])].map(c => (
              <TouchableOpacity key={c} style={[{ paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: radius.full, borderWidth: 1, marginRight: 4 }, newBudgetCat === c ? { backgroundColor: colors.primary, borderColor: colors.primary } : { borderColor: colors.borderSolid }]} onPress={() => setNewBudgetCat(c)}>
                <Text style={{ fontSize: 12, color: newBudgetCat === c ? '#fff' : colors.textSecondary }}>{c}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: spacing.sm, width: '100%' }}>
            <TextInput style={[s.inp, { flex: 1 }]} placeholder="₱ limit" placeholderTextColor={colors.textHint} keyboardType="numeric" value={newBudgetLimit} onChangeText={setNewBudgetLimit} />
            <TouchableOpacity style={s.addBtn} onPress={handleAddBudget}><Text style={s.addBtnText}>Add</Text></TouchableOpacity>
          </View>
        </View>
      </View>

      {/* Income Allocation */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Income Allocation</Text>
        <Text style={{ fontSize: font.sm, color: colors.textSecondary, paddingHorizontal: spacing.lg, paddingBottom: spacing.md }}>Set what % of each income goes to each bucket. Used by Paycheck Allocator.</Text>
        {allocs.map((a, i) => (
          <View key={i} style={s.allocRow}>
            <Text style={{ flex: 1, fontSize: font.sm, color: colors.textPrimary, fontWeight: '500' }}>{a.label}</Text>
            <TextInput style={{ width: 60, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: font.sm, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.background, textAlign: 'right' }} defaultValue={String(a.percentage || 0)} onBlur={e => handleAllocationBlur(i, e.nativeEvent.text)} keyboardType="numeric" />
            <Text style={{ fontSize: font.sm, color: colors.textHint, width: 16 }}>%</Text>
            <TouchableOpacity onPress={() => handleDeleteAllocation(i)}><Ionicons name="close-circle-outline" size={18} color={colors.danger} /></TouchableOpacity>
          </View>
        ))}
        <View style={[s.allocRow, { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs }]}>
          <Text style={{ fontSize: font.sm, fontWeight: '700', color: totalAlloc > 100 ? colors.danger : totalAlloc === 100 ? colors.success : colors.textSecondary }}>Total: {totalAlloc}% {totalAlloc > 100 ? '— over 100%!' : totalAlloc === 100 ? '— fully allocated ✓' : `— ${100 - totalAlloc}% unallocated`}</Text>
        </View>
        <View style={s.addRow}>
          <TextInput style={[s.inp, { flex: 2 }]} placeholder="Label (e.g. Investments)" placeholderTextColor={colors.textHint} value={newAllocLabel} onChangeText={setNewAllocLabel} />
          <TextInput style={[s.inp, { flex: 1 }]} placeholder="%" placeholderTextColor={colors.textHint} keyboardType="numeric" value={newAllocPct} onChangeText={setNewAllocPct} />
          <TouchableOpacity style={s.addBtn} onPress={handleAddAllocation}><Text style={s.addBtnText}>Add</Text></TouchableOpacity>
        </View>
      </View>

      {/* Alerts */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Alerts</Text>
        <View style={s.row}>
          <Text style={s.rowLabel}>Low balance threshold</Text>
          <TextInput style={{ width: 90, borderWidth: 1, borderRadius: radius.sm, paddingHorizontal: spacing.sm, paddingVertical: 4, fontSize: font.sm, color: colors.textPrimary, borderColor: colors.borderSolid, backgroundColor: colors.background, textAlign: 'right' }} value={lowAlert} onChangeText={setLowAlert} onBlur={updateLowAlert} keyboardType="numeric" />
          <Text style={{ fontSize: font.sm, color: colors.textHint, marginLeft: 4 }}>₱</Text>
        </View>
      </View>

      {/* Features */}
      <View style={s.section}>
        <Text style={s.sectionTitle}>Features</Text>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowLabel}>Couples Mode</Text>
            <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>Share budgets & transactions with a partner</Text>
          </View>
          <Switch value={!!settings?.couplesMode} onValueChange={() => handleToggle('couplesMode')} trackColor={{ false: colors.borderSolid, true: colors.primary }} thumbColor="#fff" />
        </View>
        <View style={s.row}>
          <View style={{ flex: 1 }}>
            <Text style={s.rowLabel}>Business Mode</Text>
            <Text style={{ fontSize: 12, color: colors.textHint, marginTop: 2 }}>Separate sari-sari / side hustle tracking</Text>
          </View>
          <Switch value={!!settings?.businessMode} onValueChange={() => handleToggle('businessMode')} trackColor={{ false: colors.borderSolid, true: colors.primary }} thumbColor="#fff" />
        </View>
      </View>

      {/* Danger Zone */}
      <View style={s.dangerSection}>
        <Text style={s.dangerTitle}>Danger Zone</Text>
        <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>This will sign you out AND clear your saved PIN from this device. You will need to create a new PIN on your next login.</Text>
        <TouchableOpacity style={s.dangerBtn} onPress={() => Alert.alert('Sign Out & Clear PIN', 'This will remove your PIN from this device.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Proceed', style: 'destructive', onPress: handleSignOutClearPin }])}>
          <Text style={{ color: '#fff', fontWeight: '700', fontSize: font.sm }}>Sign Out & Clear PIN</Text>
        </TouchableOpacity>
      </View>

      <View style={{ height: 80 }} />
    </ScrollView>
  )
}
