import { useState, useEffect, useMemo } from 'react'
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet,
  TextInput, ActivityIndicator, RefreshControl, Alert, SectionList,
} from 'react-native'
import { Ionicons } from '@expo/vector-icons'
import { useAuth } from '../contexts/AuthContext'
import { useTheme } from '../contexts/ThemeContext'
import { useToast } from '../contexts/ToastContext'
import { getTransactions, deleteTransaction, updateTransaction } from '../firebase/transactions'
import { getUserSettings } from '../firebase/settings'
import { formatCurrency } from '../utils/formatCurrency'
import { EXPENSE_CATEGORIES, INCOME_CATEGORIES } from '../utils/categories'
import { radius, spacing, font } from '../theme'
import QuickAdd from '../components/QuickAdd'

function groupByDate(transactions) {
  const groups = {}
  transactions.forEach(t => {
    const d = t.date?.toDate ? t.date.toDate() : new Date(t.date)
    const key = d.toLocaleDateString('en-PH', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
    if (!groups[key]) groups[key] = []
    groups[key].push(t)
  })
  return Object.entries(groups).map(([title, data]) => ({ title, data }))
}

export default function Transactions() {
  const { colors } = useTheme()
  const { currentUser } = useAuth()
  const toast = useToast()

  const [transactions, setTransactions] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('all')
  const [filterCategory, setFilterCategory] = useState('')
  const [banks, setBanks] = useState([])
  const [quickAddOpen, setQuickAddOpen] = useState(false)
  const [showFilters, setShowFilters] = useState(false)

  useEffect(() => { loadAll() }, [currentUser])

  async function loadAll() {
    if (!currentUser) return
    setLoading(true)
    try {
      const [txns, s] = await Promise.all([
        getTransactions(currentUser.uid),
        getUserSettings(currentUser.uid),
      ])
      setTransactions(txns)
      setBanks(s?.banks || [])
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

  async function handleDelete(id) {
    Alert.alert('Delete Transaction', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive',
        onPress: async () => {
          try {
            await deleteTransaction(id)
            setTransactions(prev => prev.filter(t => t.id !== id))
            toast.success('Transaction deleted')
          } catch {
            toast.error('Failed to delete')
          }
        },
      },
    ])
  }

  const filtered = useMemo(() => {
    return transactions.filter(t => {
      if (filterType === 'income' && !(t.type === 'income' || t.isIncome)) return false
      if (filterType === 'expense' && (t.type === 'income' || t.isIncome || t.type === 'transfer')) return false
      if (filterCategory && t.category !== filterCategory) return false
      if (search) {
        const q = search.toLowerCase()
        const cat = (t.category || '').toLowerCase()
        const desc = (t.description || '').toLowerCase()
        const note = (t.note || '').toLowerCase()
        if (!cat.includes(q) && !desc.includes(q) && !note.includes(q)) return false
      }
      return true
    })
  }, [transactions, filterType, filterCategory, search])

  const sections = useMemo(() => groupByDate(filtered), [filtered])

  const totals = useMemo(() => {
    const income = filtered.filter(t => t.type === 'income' || t.isIncome).reduce((s, t) => s + Math.abs(t.amount || 0), 0)
    const expense = filtered.filter(t => t.type !== 'income' && !t.isIncome && t.type !== 'transfer').reduce((s, t) => s + Math.abs(t.amount || 0), 0)
    return { income, expense }
  }, [filtered])

  const s = styles(colors)

  if (loading) {
    return <View style={s.loader}><ActivityIndicator size="large" color={colors.primary} /></View>
  }

  return (
    <>
      <View style={s.screen}>
        {/* Header */}
        <View style={s.header}>
          <Text style={s.title}>Transactions</Text>
          <TouchableOpacity onPress={() => setShowFilters(f => !f)}>
            <Ionicons name="options-outline" size={22} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>

        {/* Search */}
        <View style={[s.searchBar, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
          <Ionicons name="search-outline" size={16} color={colors.textHint} />
          <TextInput
            style={[s.searchInput, { color: colors.textPrimary }]}
            value={search}
            onChangeText={setSearch}
            placeholder="Search transactions..."
            placeholderTextColor={colors.textHint}
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={16} color={colors.textHint} />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter chips */}
        {showFilters && (
          <View style={s.filterRow}>
            {['all','income','expense'].map(f => (
              <TouchableOpacity
                key={f}
                style={[s.filterChip, filterType === f && { backgroundColor: colors.primary, borderColor: colors.primary }]}
                onPress={() => setFilterType(f)}
              >
                <Text style={[s.filterChipText, { color: filterType === f ? '#fff' : colors.textSecondary }]}>
                  {f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* Summary bar */}
        <View style={[s.summaryBar, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}>
          <View style={s.summaryItem}>
            <Text style={s.summaryLabel}>Income</Text>
            <Text style={[s.summaryValue, { color: colors.success }]}>{formatCurrency(totals.income)}</Text>
          </View>
          <View style={[s.summaryDivider, { backgroundColor: colors.borderSolid }]} />
          <View style={s.summaryItem}>
            <Text style={s.summaryLabel}>Expenses</Text>
            <Text style={[s.summaryValue, { color: colors.danger }]}>{formatCurrency(totals.expense)}</Text>
          </View>
          <View style={[s.summaryDivider, { backgroundColor: colors.borderSolid }]} />
          <View style={s.summaryItem}>
            <Text style={s.summaryLabel}>Count</Text>
            <Text style={[s.summaryValue, { color: colors.textPrimary }]}>{filtered.length}</Text>
          </View>
        </View>

        {/* List */}
        {sections.length === 0 ? (
          <View style={s.empty}>
            <Text style={[s.emptyText, { color: colors.textHint }]}>No transactions found</Text>
          </View>
        ) : (
          <SectionList
            sections={sections}
            keyExtractor={item => item.id}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={handleRefresh} tintColor={colors.primary} />}
            renderSectionHeader={({ section: { title } }) => (
              <View style={[s.dateHeader, { backgroundColor: colors.background }]}>
                <Text style={[s.dateHeaderText, { color: colors.textHint }]}>{title}</Text>
              </View>
            )}
            renderItem={({ item: t, index }) => {
              const isIncome = t.type === 'income' || t.isIncome
              const isTransfer = t.type === 'transfer'
              const amtColor = isIncome ? colors.success : isTransfer ? colors.warning : colors.danger
              const prefix = isIncome ? '+' : isTransfer ? '↔' : '-'

              return (
                <TouchableOpacity
                  style={[s.txnRow, { backgroundColor: colors.surfaceSolid, borderColor: colors.borderSolid }]}
                  onLongPress={() => !isTransfer && handleDelete(t.id)}
                  activeOpacity={0.8}
                >
                  <View style={[s.txnIcon, { backgroundColor: colors.primaryLight }]}>
                    <Text style={[s.txnIconText, { color: colors.primary }]}>
                      {isIncome ? '↑' : isTransfer ? '↔' : '↓'}
                    </Text>
                  </View>
                  <View style={s.txnMeta}>
                    <Text style={[s.txnCat, { color: colors.textPrimary }]} numberOfLines={1}>
                      {t.category || t.description || (isTransfer ? 'Transfer' : 'Transaction')}
                    </Text>
                    {!!t.description && t.description !== t.category && (
                      <Text style={[s.txnDesc, { color: colors.textHint }]} numberOfLines={1}>{t.description}</Text>
                    )}
                    {(t.bank || t.paymentMethod) && (
                      <Text style={[s.txnBank, { color: colors.textHint }]}>
                        {[t.bank, t.paymentMethod].filter(Boolean).join(' · ')}
                      </Text>
                    )}
                  </View>
                  <Text style={[s.txnAmt, { color: amtColor }]}>
                    {prefix}{formatCurrency(Math.abs(t.amount))}
                  </Text>
                </TouchableOpacity>
              )
            }}
            contentContainerStyle={{ paddingBottom: 120 }}
          />
        )}
      </View>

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
  loader: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: colors.background },
  header: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingHorizontal: spacing.lg, paddingTop: 60, paddingBottom: spacing.md,
  },
  title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary },

  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: spacing.lg, paddingHorizontal: spacing.md,
    paddingVertical: 10, borderRadius: radius.md,
    borderWidth: 1, marginBottom: spacing.sm,
  },
  searchInput: { flex: 1, fontSize: font.sm, padding: 0 },

  filterRow: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.lg, marginBottom: spacing.sm,
  },
  filterChip: {
    paddingHorizontal: spacing.md, paddingVertical: 6,
    borderRadius: radius.full, borderWidth: 1, borderColor: colors.borderSolid,
  },
  filterChipText: { fontSize: font.sm, fontWeight: '600' },

  summaryBar: {
    flexDirection: 'row', marginHorizontal: spacing.lg,
    borderRadius: radius.md, borderWidth: 1,
    marginBottom: spacing.sm, overflow: 'hidden',
  },
  summaryItem: { flex: 1, alignItems: 'center', paddingVertical: spacing.sm },
  summaryLabel: { fontSize: 11, color: colors.textHint, marginBottom: 2 },
  summaryValue: { fontSize: font.sm, fontWeight: '700' },
  summaryDivider: { width: 1 },

  dateHeader: {
    paddingHorizontal: spacing.lg, paddingVertical: 6,
  },
  dateHeaderText: { fontSize: 12, fontWeight: '600', textTransform: 'uppercase', letterSpacing: 0.5 },

  txnRow: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    marginHorizontal: spacing.lg, marginBottom: spacing.xs,
    padding: spacing.md, borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
  txnIcon: {
    width: 36, height: 36, borderRadius: 18,
    justifyContent: 'center', alignItems: 'center',
  },
  txnIconText: { fontSize: font.md, fontWeight: '700' },
  txnMeta: { flex: 1 },
  txnCat: { fontSize: font.sm, fontWeight: '600' },
  txnDesc: { fontSize: 12, marginTop: 1 },
  txnBank: { fontSize: 11, marginTop: 1 },
  txnAmt: { fontSize: font.base, fontWeight: '700' },

  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', paddingTop: 80 },
  emptyText: { fontSize: font.base },

  fab: {
    position: 'absolute', right: spacing.xl, bottom: 90,
    width: 56, height: 56, borderRadius: 28,
    justifyContent: 'center', alignItems: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25, shadowRadius: 8, elevation: 6,
  },
  fabText: { fontSize: 28, color: '#fff', lineHeight: 30, fontWeight: '400' },
})
