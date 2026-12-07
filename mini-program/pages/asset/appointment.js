// pages/asset/appointment.js — 我的预约详情
const app = getApp()

Page({
  data: {
    loading: true,
    appointment: null,
    assetLocation: '',
    statusText: '',
    statusClass: ''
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

  async loadAppointment() {
    this.setData({ loading: true })
    try {
      const res = await app.request({ url: '/api/appointments?id=' + this.appointmentId })
      if (res.success && res.data) {
        const a = res.data
        const statusMap = { pending: '待确认', confirmed: '已确认', cancelled: '已取消', completed: '已完成' }
        this.setData({
          appointment: {
            ...a,
            createdText: this.formatTime(a.created_at),
            updatedText: this.formatTime(a.updated_at)
          },
          assetLocation: [a.asset_province, a.asset_city, a.asset_district].filter(Boolean).join(' · '),
          statusText: statusMap[a.status] || a.status || '未知状态',
          statusClass: 'status-' + (a.status || 'pending')
        })
      } else {
        wx.showToast({ title: res.error || '预约加载失败', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  goAsset() {
    const assetId = this.data.appointment && this.data.appointment.asset_id
    if (assetId) wx.navigateTo({ url: '/pages/asset/detail?id=' + assetId })
  }
})
