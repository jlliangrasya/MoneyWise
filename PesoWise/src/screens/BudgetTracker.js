import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, Modal, Alert, ActivityIndicator, RefreshControl,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getBudgets, addBudget, updateBudget, deleteBudget } from '../firebase/budgets'
import { getTransactions } from '../firebase/transactions'
import { getActiveBudgetPeriod, createBudgetPeriod, endBudgetPeriod } from '../firebase/budgetPeriods'
import { calculateBudgetStatus } from '../engine/budgetStatus'
import { formatCurrency } from '../utils/formatCurrency'
import { EXPENSE_CATEGORIES } from '../utils/categories'
import { getMonthLabel } from '../utils/dateHelpers'
import { radius, spacing, font } from '../theme'

export default function BudgetTracker() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()

  const [budgets, setBudgets] = useState([])
  const [transactions, setTransactions] = useState([])
  const [activePeriod, setActivePeriod] = useState(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [addModalOpen, setAddModalOpen] = useState(false)
  const [editBudget, setEditBudget] = useState(null)
  const [newCategory, setNewCategory] = useState('')
  const [newLimit, setNewLimit] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { loadAll() }, [currentUser])

  async function loadAll() {
    if (!currentUser) return
    setLoading(true)
    try {
      const [b, txns, ap] = await Promise.all([
        getBudgets(currentUser.uid),
        getTransactions(currentUser.uid),
        getActiveBudgetPeriod(currentUser.uid),
      ])
      setBudgets(b)
      setTransactions(txns)
      setActivePeriod(ap)
    } catch (err) {
      console.error(err)
    }
    setLoading(false)
  }

  async function handleRefresh() {
    setRefreshing(true)
    await loadAll()
    setRefreshing(false)
  }

  const monthLabel = getMonthLabel()

  const budgetStatuses = useMemo(() => {
    return budgets
      .map(b => ({
        ...b,
        status: calculateBudgetStatus(b.category, b.monthlyLimit, transactions, monthLabel),
      }))
      .sort((a, b) => b.status.spent - a.status.spent)
  }, [budgets, transactions, monthLabel])

  const totalBudgeted = budgets.reduce((s, b) => s + (b.monthlyLimit || 0), 0)
  const totalSpent = budgetStatuses.reduce((s, b) => s + (b.status.spent || 0), 0)
  const overallPct = totalBudgeted > 0 ? Math.min(totalSpent / totalBudgeted, 1) : 0

  async function handleSave() {
    if (!newCategory) {
      toast.error('Select a category')
      return
    }
    if (!newLimit || isNaN(Number(newLimit)) || Number(newLimit) <= 0) {
      toast.error('Enter a valid limit')
      return
    }
    setSaving(true)
    try {
      if (editBudget) {
        await updateBudget(editBudget.id, { category: newCategory, monthlyLimit: Number(newLimit) })
        toast.success('Budget updated')
      } else {
        await addBudget(currentUser.uid, { category: newCategory, monthlyLimit: Number(newLimit) })
        toast.success('Budget added')
      }
      setAddModalOpen(false)
      setEditBudget(null)
      setNewCategory('')
      setNewLimit('')
      loadAll()
    } catch {
      toast.error('Failed to save budget')
    }
    setSaving(false)
  }

  async function handleDelete(b) {
    Alert.alert('Delete Budget', `Remove "${b.category}" budget?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteBudget(b.id)
            loadAll()
            toast.success('Budget deleted')
          } catch {
            toast.error('Failed to delete')
          }
        },
      },
    ])
  }

  function openEdit(b) {
    setEditBudget(b)
    setNewCategory(b.category)
    setNewLimit(String(b.monthlyLimit))
    setAddModalOpen(true)
  }

  const s = styles(colors)
  const usedCategories = new Set(budgets.map(b => b.category))
  const availableCategories = EXPENSE_CATEGORIES.filter(c => !usedCategories.has(c) || (editBudget && editBudget.category === c))

  if (loading) {
    return <View style={s.loader}><ActivityIndicator size="large" color={colors.primary} /></View>
  }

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
            <Text style={s.title}>Budget Tracker</Text>
            <Text style={s.subtitle}>{monthLabel}</Text>
          </View>
          <TouchableOpacity
            style={[s.addBtn, { backgroundColor: colors.primary }]}
            onPress={() => { setEditBudget(null); setNewCategory(''); setNewLimit(''); setAddModalOpen(true) }}
          >
            <Text style={s.addBtnText}>+ Add</Text>
          </TouchableOpacity>
        </View>

        {/* Overall Summary */}
        <View style={[s.card, { marginBottom: spacing.lg }]}>
          <View style={s.cardRow}>
            <Text style={s.cardLabel}>Overall Budget</Text>
            <Text style={[s.cardMeta, { color: overallPct > 1 ? colors.danger : colors.textSecondary }]}>
              {formatCurrency(totalSpent)} / {formatCurrency(totalBudgeted)}
            </Text>
          </View>
          <View style={[s.barTrack, { backgroundColor: colors.borderSolid, marginVertical: spacing.sm }]}>
            <View style={[s.barFill, {
              width: `${overallPct * 100}%`,
              backgroundColor: overallPct > 1 ? colors.danger : overallPct > 0.8 ? colors.warning : colors.success,
            }]} />
          </View>
          <View style={s.cardRow}>
            <Text style={[s.remaining, { color: totalBudgeted - totalSpent >= 0 ? colors.success : colors.danger }]}>
              {totalBudgeted - totalSpent >= 0
                ? `${formatCurrency(totalBudgeted - totalSpent)} remaining`
                : `${formatCurrency(totalSpent - totalBudgeted)} over budget`}
            </Text>
            <Text style={[s.pctText, { color: colors.textHint }]}>{(overallPct * 100).toFixed(0)}%</Text>
          </View>
        </View>

        {/* Budget Cards */}
        {budgetStatuses.length === 0 ? (
          <View style={s.empty}>
            <Text style={[s.emptyText, { color: colors.textHint }]}>No budgets yet. Tap "+ Add" to get started.</Text>
          </View>
        ) : (
          budgetStatuses.map(b => {
            const st = b.status
            const pct = Math.min(st.spent / (b.monthlyLimit || 1), 1)
            const overBudget = st.spent > b.monthlyLimit
            const warningLevel = pct > 1 ? 'over' : pct > 0.8 ? 'warning' : 'good'
            const barColor = warningLevel === 'over' ? colors.danger : warningLevel === 'warning' ? colors.warning : colors.success
            const bgColor = warningLevel === 'over' ? colors.dangerLight : warningLevel === 'warning' ? colors.warningLight : colors.surfaceSolid

            return (
              <View key={b.id} style={[s.budgetCard, { backgroundColor: bgColor, borderColor: colors.borderSolid }]}>
                <View style={s.budgetCardHeader}>
                  <Text style={[s.budgetCat, { color: colors.textPrimary }]}>{b.category}</Text>
                  <View style={s.budgetActions}>
                    <TouchableOpacity onPress={() => openEdit(b)} style={s.iconBtn}>
                      <Ionicons name="pencil-outline" size={16} color={colors.textSecondary} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={() => handleDelete(b)} style={s.iconBtn}>
                      <Ionicons name="trash-outline" size={16} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={[s.barTrack, { backgroundColor: colors.borderSolid }]}>
                  <View style={[s.barFill, { width: `${Math.min(pct, 1) * 100}%`, backgroundColor: barColor }]} />
                </View>

                <View style={s.budgetCardBottom}>
                  <Text style={[s.spentText, { color: overBudget ? colors.danger : colors.textPrimary }]}>
                    {formatCurrency(st.spent)} spent
                  </Text>
                  <Text style={[s.limitText, { color: colors.textSecondary }]}>
                    of {formatCurrency(b.monthlyLimit)}
                  </Text>
                  <Text style={[s.pctBadge, { color: barColor, backgroundColor: barColor + '18' }]}>
                    {(pct * 100).toFixed(0)}%
                  </Text>
                </View>

                {overBudget && (
                  <Text style={[s.overMsg, { color: colors.danger }]}>
                    ⚠ Over by {formatCurrency(st.spent - b.monthlyLimit)}
                  </Text>
                )}
              </View>
            )
          })
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      {/* Add/Edit Modal */}
      <Modal visible={addModalOpen} animationType="slide" transparent onRequestClose={() => setAddModalOpen(false)}>
        <View style={s.overlay}>
          <TouchableOpacity style={s.backdrop} onPress={() => setAddModalOpen(false)} />
          <View style={[s.sheet, { backgroundColor: colors.surfaceSolid }]}>
            <View style={s.handle} />
            <Text style={[s.sheetTitle, { color: colors.textPrimary }]}>
              {editBudget ? 'Edit Budget' : 'Add Budget'}
            </Text>

            <Text style={[s.inputLabel, { color: colors.textSecondary }]}>Category</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: spacing.md }}>
              {availableCategories.map(c => (
                <TouchableOpacity
                  key={c}
                  style={[s.catChip, newCategory === c && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                  onPress={() => setNewCategory(c)}
                >
                  <Text style={[s.catChipText, { color: newCategory === c ? '#fff' : colors.textSecondary }]}>{c}</Text>
                </TouchableOpacity>
              ))}
            </ScrollView>

            <Text style={[s.inputLabel, { color: colors.textSecondary }]}>Monthly Limit (₱)</Text>
            <TextInput
              style={[s.modalInput, { backgroundColor: colors.background, borderColor: colors.borderSolid, color: colors.textPrimary }]}
              value={newLimit}
              onChangeText={setNewLimit}
              keyboardType="numeric"
              placeholder="e.g. 5000"
              placeholderTextColor={colors.textHint}
            />

            <TouchableOpacity
              style={[s.saveBtn, { backgroundColor: colors.primary }, saving && { opacity: 0.7 }]}
              onPress={handleSave}
              disabled={saving}
            >
              <Text style={s.saveBtnText}>{saving ? 'Saving...' : 'Save Budget'}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </>
  )
}

const styles = (colors) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg, paddingTop: 60 },
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },

  header: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: spacing.lg },
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary },
  subtitle: { fontSize: font.sm, color: colors.textSecondary, marginTop: 2 },
  addBtn: { paddingHorizontal: spacing.lg, paddingVertical: 8, borderRadius: radius.md },
  addBtnText: { color: '#fff', fontSize: font.sm, fontWeight: '700' },

  card: {
    backgroundColor: colors.surfaceSolid,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.borderSolid,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04, shadowRadius: 8, elevation: 2,
  },
  cardRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardLabel: { fontSize: font.sm, color: colors.textSecondary, fontWeight: '500' },
  cardMeta: { fontSize: font.sm, fontWeight: '600' },
  barTrack: { height: 8, borderRadius: 4, overflow: 'hidden' },
  barFill: { height: 8, borderRadius: 4 },
  remaining: { fontSize: font.sm, fontWeight: '600' },
  pctText: { fontSize: font.sm, fontWeight: '500' },

  empty: { alignItems: 'center', paddingTop: 60 },
  emptyText: { fontSize: font.base, textAlign: 'center' },

  budgetCard: {
    borderRadius: radius.lg, padding: spacing.lg,
    marginBottom: spacing.md, borderWidth: StyleSheet.hairlineWidth,
  },
  budgetCardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.md },
  budgetCat: { fontSize: font.base, fontWeight: '700', flex: 1 },
  budgetActions: { flexDirection: 'row', gap: 8 },
  iconBtn: { padding: 4 },
  budgetCardBottom: { flexDirection: 'row', alignItems: 'center', marginTop: 8, gap: 6 },
  spentText: { fontSize: font.sm, fontWeight: '600' },
  limitText: { fontSize: font.sm, flex: 1 },
  pctBadge: { fontSize: 12, fontWeight: '700', paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.full },
  overMsg: { fontSize: 12, fontWeight: '600', marginTop: 6 },

  overlay: { flex: 1, justifyContent: 'flex-end' },
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
  sheet: { borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg },
  sheetTitle: { fontSize: font.md, fontWeight: '700', marginBottom: spacing.lg },
  inputLabel: { fontSize: font.sm, fontWeight: '600', marginBottom: spacing.xs },
  catChip: {
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.full, borderWidth: 1, borderColor: colors.borderSolid, marginRight: spacing.sm,
  },
  catChipText: { fontSize: font.sm, fontWeight: '500' },
  modalInput: {
    borderWidth: 1, borderRadius: radius.md,
    paddingHorizontal: spacing.md, paddingVertical: spacing.md,
    fontSize: font.base, marginBottom: spacing.lg,
  },
  saveBtn: { borderRadius: radius.md, paddingVertical: 15, alignItems: 'center' },
  saveBtnText: { color: '#fff', fontSize: font.base, fontWeight: '700' },
})
