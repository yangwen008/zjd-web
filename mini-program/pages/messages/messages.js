// pages/messages/messages.js — 消息页
const app = getApp()

Page({
  data: {
    activeTab: 'all',
    messages: [],
    loading: false,
    isLoggedIn: false,
    deletingId: 0
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 2 })
    }
    const targetTab = app.globalData._messageTab
    if (targetTab) {
      app.globalData._messageTab = ''
      this.setData({ activeTab: targetTab })
    }
    // 检查登录状态
    const token = app.globalData.token
    if (!token) {
      this.setData({ isLoggedIn: false, messages: [], loading: false })
      return
    }
    this.setData({ isLoggedIn: true })
    this.loadMessages()
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/index' })
  },

  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
    this.loadMessages()
  },

  async loadMessages() {
    this.setData({ loading: true })
    // 从本地缓存和API加载消息
    const messages = []

    // 加载预约记录（GET /api/appointments 不带 assetId = 当前用户预约列表，含 asset_title）
    try {
      const apptRes = await app.request({ url: '/api/appointments' }).catch(() => null)
      if (apptRes && apptRes.success && apptRes.data) {
        apptRes.data.forEach(a => {
          const statusMap = { pending: '待确认', confirmed: '已确认', cancelled: '已取消', completed: '已完成' }
          messages.push({
            id: 'appt-' + a.id,
            appointmentId: a.id,
            type: 'appointment',
            icon: '📞',
            title: '预约带看',
            desc: (a.asset_title || '资产') + ' - ' + (statusMap[a.status] || a.status),
            time: (a.created_at || '').slice(0, 10),
            unread: a.status === 'pending' ? 1 : 0
          })
        })
      }
    } catch (e) {}

    // 加载当前用户资产收到的线索（接口按资产归属过滤，不受用户角色影响）
    try {
      const leadRes = await app.request({ url: '/api/dashboard/leads' }).catch(() => null)
      if (leadRes && leadRes.success && leadRes.data) {
        leadRes.data.slice(0, 10).forEach(l => {
          messages.push({
            id: 'lead-' + l.id,
            appointmentId: l.appointment_id || null,
            appointmentStatus: l.appointment_status || '',
            type: 'lead',
            icon: '📋',
            title: '新线索',
            desc: (l.asset_title || '资产') + ' - ' + (l.user_nickname || l.contact_name || '有人感兴趣'),
            time: (l.created_at || '').slice(0, 10),
            unread: l.appointment_id ? (l.appointment_status === 'pending' ? 1 : 0) : (l.status === 'new' ? 1 : 0)
          })
        })
      }
    } catch (e) {}

    // 按时间排序
    messages.sort((a, b) => b.time.localeCompare(a.time))

    // 按类型筛选
    let filtered = messages
    if (this.data.activeTab !== 'all') {
      filtered = messages.filter(m => m.type === this.data.activeTab)
    }

    this.setData({ messages: filtered, loading: false })
  },

  deleteAppointment(e) {
    const id = Number(e.currentTarget.dataset.id)
    if (!id || this.data.deletingId) return
    wx.showModal({
      title: '删除预约',
      content: '确定删除这条预约记录吗？删除后不可恢复。',
      confirmText: '删除',
      confirmColor: '#d94848',
      success: async (res) => {
        if (!res.confirm) return
        this.setData({ deletingId: id })
        try {
          const r = await app.request({ url: '/api/appointments?id=' + id, method: 'DELETE' })
          if (r.success) {
            this.setData({ messages: this.data.messages.filter(item => item.appointmentId !== id) })
            wx.showToast({ title: '预约已删除', icon: 'none' })
          } else {
            wx.showToast({ title: r.error || '删除失败', icon: 'none' })
          }
        } catch (e) {
          wx.showToast({ title: '网络异常，删除失败', icon: 'none' })
        } finally {
          this.setData({ deletingId: 0 })
        }
      }
    })
  },

  goDetail(e) {
    const item = e.currentTarget.dataset.item
    if (item.type === 'appointment') {
      wx.navigateTo({ url: '/pages/asset/appointment?id=' + item.appointmentId })
    } else if (item.type === 'lead') {
      if (item.appointmentId) {
        wx.navigateTo({ url: '/pages/asset/appointment?id=' + item.appointmentId })
      } else {
        wx.navigateTo({ url: '/pages/asset/asset' })
      }
    }
  }
})
