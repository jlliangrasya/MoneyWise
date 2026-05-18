import { useState, useEffect } from 'react'
import { View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, ActivityIndicator, Modal, Alert } from 'react-native'
import { useRouter } from 'expo-router'
import { Ionicons } from '@expo/vector-icons'
import { useTheme } from '../contexts/ThemeContext'
import { getAllUsers, approveUser, rejectUser } from '../firebase/settings'
import { radius, spacing, font } from '../theme'

const TABS = ['pending','approved','rejected']

export default function AdminDashboard() {
  const { colors } = useTheme()
  const router = useRouter()
  const [users, setUsers] = useState([])
  const [activeTab, setActiveTab] = useState('pending')
  const [loading, setLoading] = useState(true)
  const [actionLoading, setActionLoading] = useState(null)
  const [rejectTarget, setRejectTarget] = useState(null)
  const [rejectReason, setRejectReason] = useState('')

  async function loadUsers() {
    setLoading(true)
    try { setUsers(await getAllUsers()) } finally { setLoading(false) }
  }
  useEffect(() => { loadUsers() }, [])

  const filtered = users.filter(u => (u.status || 'approved') === activeTab)
  const counts = {
    pending: users.filter(u => (u.status || 'approved') === 'pending').length,
    approved: users.filter(u => (u.status || 'approved') === 'approved').length,
    rejected: users.filter(u => (u.status || 'approved') === 'rejected').length,
  }

  async function handleApprove(uid) {
    setActionLoading(uid)
    try { await approveUser(uid); await loadUsers() } finally { setActionLoading(null) }
  }
  async function handleRejectConfirm() {
    if (!rejectTarget) return
    setActionLoading(rejectTarget)
    try { await rejectUser(rejectTarget, rejectReason.trim()); setRejectTarget(null); setRejectReason(''); await loadUsers() } finally { setActionLoading(null) }
  }

  function formatDate(ts) {
    if (!ts) return '—'
    const d = ts.toDate ? ts.toDate() : new Date(ts)
    return d.toLocaleDateString('en-PH', { year:'numeric', month:'short', day:'numeric' })
  }

  const s = StyleSheet.create({
    screen: { flex: 1, backgroundColor: colors.background },
    header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, paddingTop: 60 },
    title: { fontSize: font.xl, fontWeight: '700', color: colors.textPrimary },
    tabs: { flexDirection: 'row', marginHorizontal: spacing.lg, marginBottom: spacing.md, borderRadius: radius.md, borderWidth: 1, borderColor: colors.borderSolid, overflow: 'hidden' },
    tab: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', paddingVertical: 10, gap: 4 },
    tabText: { fontSize: font.sm, fontWeight: '600' },
    badge: { fontSize: 10, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 8 },
    card: { backgroundColor: colors.surfaceSolid, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.borderSolid, marginHorizontal: spacing.lg, marginBottom: spacing.md, padding: spacing.lg },
    cardHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginBottom: spacing.md },
    avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.primaryLight, justifyContent: 'center', alignItems: 'center' },
    email: { fontSize: font.sm, fontWeight: '600', color: colors.textPrimary },
    date: { fontSize: 12, color: colors.textHint, marginTop: 2 },
    adminBadge: { fontSize: 10, fontWeight: '700', color: colors.primary, backgroundColor: colors.primaryLight, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, alignSelf: 'flex-start', marginTop: 2 },
    refRow: { flexDirection: 'row', justifyContent: 'space-between', paddingTop: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.borderSolid, marginTop: spacing.sm },
    actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
    approveBtn: { flex: 1, backgroundColor: colors.success, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center' },
    rejectBtn: { flex: 1, backgroundColor: colors.dangerLight, borderWidth: 1, borderColor: colors.danger, paddingVertical: 10, borderRadius: radius.md, alignItems: 'center' },
    approveBtnText: { color: '#fff', fontWeight: '700', fontSize: font.sm },
    rejectBtnText: { color: colors.danger, fontWeight: '700', fontSize: font.sm },
    overlay: { flex: 1, justifyContent: 'flex-end' },
    backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(0,0,0,0.4)' },
    sheet: { backgroundColor: colors.surfaceSolid, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: spacing.xl },
    handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.borderSolid, alignSelf: 'center', marginBottom: spacing.lg },
    textArea: { borderWidth: 1, borderColor: colors.borderSolid, borderRadius: radius.md, padding: spacing.md, color: colors.textPrimary, fontSize: font.sm, minHeight: 80, textAlignVertical: 'top', marginBottom: spacing.lg },
  })

  return (
    <>
      <View style={s.screen}>
        <View style={s.header}>
          <TouchableOpacity onPress={() => router.back()}><Ionicons name="arrow-back" size={22} color={colors.textSecondary} /></TouchableOpacity>
          <Text style={s.title}>User Management</Text>
        </View>

        <View style={s.tabs}>
          {TABS.map((tab, i) => {
            const active = activeTab === tab
            return (
              <TouchableOpacity key={tab} style={[s.tab, active && { backgroundColor: colors.primary }]} onPress={() => setActiveTab(tab)}>
                <Text style={[s.tabText, { color: active ? '#fff' : colors.textSecondary }]}>{tab.charAt(0).toUpperCase() + tab.slice(1)}</Text>
                {counts[tab] > 0 && <View style={[s.badge, { backgroundColor: tab === 'pending' ? colors.warning : tab === 'rejected' ? colors.danger : colors.success }]}><Text style={{ color: '#fff', fontSize: 10, fontWeight: '700' }}>{counts[tab]}</Text></View>}
              </TouchableOpacity>
            )
          })}
        </View>

        {loading
          ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><ActivityIndicator size="large" color={colors.primary} /></View>
          : filtered.length === 0
            ? <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center' }}><Text style={{ color: colors.textHint, fontSize: font.base }}>No {activeTab} users</Text></View>
            : <ScrollView contentContainerStyle={{ paddingBottom: 80 }}>
                {filtered.map(user => (
                  <View key={user.id} style={s.card}>
                    <View style={s.cardHeader}>
                      <View style={s.avatar}><Text style={{ fontSize: font.md, fontWeight: '700', color: colors.primary }}>{(user.email || user.id).slice(0,2).toUpperCase()}</Text></View>
                      <View style={{ flex: 1 }}>
                        <Text style={s.email}>{user.email || 'No email'}</Text>
                        <Text style={s.date}>Joined {formatDate(user.createdAt)}</Text>
                        {user.role === 'superadmin' && <View style={s.adminBadge}><Text style={{ fontSize: 10, fontWeight: '700', color: colors.primary }}>Admin</Text></View>}
                      </View>
                    </View>
                    <View style={s.refRow}>
                      <Text style={{ fontSize: font.sm, color: colors.textSecondary }}>GCash Ref</Text>
                      <Text style={{ fontSize: font.sm, fontWeight: '600', color: user.paymentReference ? colors.textPrimary : colors.textHint }}>{user.paymentReference || 'No payment yet'}</Text>
                    </View>
                    {user.status === 'rejected' && user.rejectedReason && (
                      <View style={{ marginTop: spacing.sm }}>
                        <Text style={{ fontSize: 12, color: colors.textHint }}>Reason: {user.rejectedReason}</Text>
                      </View>
                    )}
                    <View style={s.actions}>
                      {user.status === 'pending' && <>
                        <TouchableOpacity style={s.approveBtn} onPress={() => handleApprove(user.id)} disabled={actionLoading === user.id}>
                          {actionLoading === user.id ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.approveBtnText}>Approve</Text>}
                        </TouchableOpacity>
                        <TouchableOpacity style={s.rejectBtn} onPress={() => { setRejectTarget(user.id); setRejectReason('') }} disabled={!!actionLoading}>
                          <Text style={s.rejectBtnText}>Reject</Text>
                        </TouchableOpacity>
                      </>}
                      {user.status === 'approved' && (
                        <TouchableOpacity style={s.rejectBtn} onPress={() => { setRejectTarget(user.id); setRejectReason('') }} disabled={!!actionLoading}>
                          <Text style={s.rejectBtnText}>Revoke Access</Text>
                        </TouchableOpacity>
                      )}
                      {user.status === 'rejected' && (
                        <TouchableOpacity style={s.approveBtn} onPress={() => handleApprove(user.id)} disabled={!!actionLoading}>
                          {actionLoading === user.id ? <ActivityIndicator size="small" color="#fff" /> : <Text style={s.approveBtnText}>Re-approve</Text>}
                        </TouchableOpacity>
                      )}
                    </View>
                  </View>
                ))}
              </ScrollView>
        }
      </View>

      <Modal visible={!!rejectTarget} animationType="slide" transparent onRequestClose={() => setRejectTarget(null)}>
        <View style={s.overlay}>
          <TouchableOpacity style={s.backdrop} onPress={() => setRejectTarget(null)} />
          <View style={s.sheet}>
            <View style={s.handle} />
            <Text style={{ fontSize: font.md, fontWeight: '700', color: colors.textPrimary, marginBottom: spacing.xs }}>Reject / Revoke Access</Text>
            <Text style={{ fontSize: font.sm, color: colors.textSecondary, marginBottom: spacing.lg }}>Optionally provide a reason for the user.</Text>
            <TextInput style={s.textArea} placeholder="Reason (optional)" placeholderTextColor={colors.textHint} value={rejectReason} onChangeText={setRejectReason} multiline numberOfLines={3} />
            <View style={{ flexDirection: 'row', gap: spacing.md }}>
              <TouchableOpacity style={[s.rejectBtn, { flex: 1 }]} onPress={handleRejectConfirm} disabled={!!actionLoading}>
                {actionLoading ? <ActivityIndicator size="small" color={colors.danger} /> : <Text style={s.rejectBtnText}>Confirm</Text>}
              </TouchableOpacity>
              <TouchableOpacity style={[s.approveBtn, { flex: 1, backgroundColor: colors.borderSolid }]} onPress={() => setRejectTarget(null)}>
                <Text style={{ color: colors.textPrimary, fontWeight: '700', fontSize: font.sm }}>Cancel</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </>
  )
}
