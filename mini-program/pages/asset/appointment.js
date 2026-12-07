// pages/asset/appointment.js — 我的预约 / 预约线索详情
const app = getApp()

Page({
  data: {
    loading: true,
    appointment: null,
    assetLocation: '',
    statusText: '',
    statusClass: '',
    canManage: false,
    managing: false
  },

  onLoad(options) {
    this.appointmentId = Number(options.id)
    if (!this.appointmentId) {
      this.setData({ loading: false })
      wx.showToast({ title: '预约ID无效', icon: 'none' })
      return
    }
    this.loadAppointment()
  },

  formatTime(value) {
    return (value || '').replace('T', ' ').slice(0, 16)
  },

  getStatusText(status) {
    const statusMap = { pending: '待确认', confirmed: '已确认', cancelled: '已取消', completed: '已完成' }
    return statusMap[status] || status || '未知状态'
  },

  async loadAppointment() {
    this.setData({ loading: true })
    try {
      const res = await app.request({ url: '/api/appointments?id=' + this.appointmentId })
      if (res.success && res.data) {
        const a = res.data
        const canManage = !!a.can_manage
        this.setData({
          appointment: {
            ...a,
            createdText: this.formatTime(a.created_at),
            updatedText: this.formatTime(a.updated_at)
          },
          assetLocation: [a.asset_province, a.asset_city, a.asset_district].filter(Boolean).join(' · '),
          statusText: this.getStatusText(a.status),
          statusClass: 'status-' + (a.status || 'pending'),
          canManage
        })
        wx.setNavigationBarTitle({ title: canManage ? '预约线索' : '预约详情' })
      } else {
        wx.showToast({ title: res.error || '预约加载失败', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  manageAppointment(e) {
    const action = e.currentTarget.dataset.action
    if (this.data.managing || !this.data.canManage || this.data.appointment.status !== 'pending') return
    const isConfirm = action === 'confirm'
    wx.showModal({
      title: isConfirm ? '确认预约' : '取消预约',
      content: isConfirm ? '确定接受这条预约吗？' : '确定取消这条预约吗？',
      confirmText: isConfirm ? '确认' : '取消预约',
      confirmColor: isConfirm ? '#2f8c75' : '#d94848',
      success: async (modal) => {
        if (!modal.confirm) return
        this.setData({ managing: true })
        try {
          const res = await app.request({
            url: '/api/appointments', method: 'PATCH',
            data: { id: this.appointmentId, action }
          })
          if (res.success && res.data) {
            const status = res.data.status
            this.setData({
              appointment: { ...this.data.appointment, status },
              statusText: this.getStatusText(status),
              statusClass: 'status-' + status
            })
            wx.showToast({ title: isConfirm ? '已确认预约' : '已取消预约', icon: 'none' })
          } else {
            wx.showToast({ title: res.error || '操作失败', icon: 'none' })
          }
        } catch (e) {
          wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
        } finally {
          this.setData({ managing: false })
        }
      }
    })
  },

  goAsset() {
    const assetId = this.data.appointment && this.data.appointment.asset_id
    if (assetId) wx.navigateTo({ url: '/pages/asset/detail?id=' + assetId })
  }
})
