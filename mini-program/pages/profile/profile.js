// pages/profile/profile.js — 我的页
const app = getApp()

Page({
  data: {
    user: null,
    isLoggedIn: false,
    roleLabel: '普通用户',
    stats: { assets: 0, favorites: 0, appointments: 0, leads: 0 }
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 3 })
    }
    this.refreshUser()
  },

  refreshUser() {
    // 优先从 globalData 读，降级从 storage 恢复
    let user = app.globalData.user
    let token = app.globalData.token
    if (!token) {
      token = wx.getStorageSync('token') || ''
      if (token) app.globalData.token = token
    }
    if (!user) {
      user = wx.getStorageSync('user') || null
      if (user) app.globalData.user = user
    }
    if (user && token) {
      const roleMap = {
        'user': '普通用户', 'broker': '合伙人', 'village_org': '村集体',
        'project_publisher': '项目发布者', 'notary': '公证处', 'lawyer': '律师',
        'fengshui': '风水师', 'admin': '平台运营', 'superadmin': '超级管理员'
      }
      const roleTips = {
        'broker': ' · 您可以发布房源、查看客户线索',
        'village_org': ' · 您可以发布村委直发资产、查看线索',
        'project_publisher': ' · 您可以发布大宗路演项目',
        'notary': ' · 您可以在交易服务中心展示公证服务',
        'lawyer': ' · 您可以在交易服务中心展示法律服务',
        'fengshui': ' · 您可以在交易服务中心展示风水勘察服务'
      }
      this.setData({
        user,
        isLoggedIn: true,
        avatarFull: app.fullUrl(user.avatar_url || ''),
        roleLabel: roleMap[user.role] || '普通用户',
        roleTip: roleTips[user.role] || ''
      })
      this.loadStats()
    } else {
      this.setData({ user: null, isLoggedIn: false })
    }
  },

  async loadStats() {
    try {
      const res = await app.request({ url: '/api/dashboard/stats' })
      if (res.success && res.data) {
        const d = res.data
        // 修复 Bug：API 返回的是 totalAssets/totalFavorites/...，旧版直接 setData 导致 wxml 读 stats.assets 等字段恒为 0
        this.setData({
          stats: {
            assets: d.totalAssets || 0,
            favorites: d.totalFavorites || 0,
            appointments: d.totalAppointments || 0,
            leads: d.totalLeads || 0
          }
        })
      }
    } catch (e) {}
  },

  goLogin() {
    wx.navigateTo({ url: '/pages/login/index' })
  },

  goSettings() {
    wx.navigateTo({ url: '/pages/settings/settings' })
  },

  goMyAssets() {
    wx.navigateTo({ url: '/pages/asset/asset' })
  },

  goPage(e) {
    const url = e.currentTarget.dataset.url
    wx.navigateTo({ url })
  },

  goAppointments() {
    app.globalData._messageTab = 'appointment'
    wx.switchTab({ url: '/pages/messages/messages' })
  },

  goMessages() {
    wx.switchTab({ url: '/pages/messages/messages' })
  },

  goFavorites() {
    app.globalData._openFavorites = true
    wx.switchTab({ url: '/pages/search/search' })
  },

  logout() {
    wx.showModal({
      title: '确认退出',
      content: '退出后需要重新登录',
      success: (res) => {
        if (res.confirm) {
          app.globalData.token = ''
          app.globalData.user = null
          wx.removeStorageSync('token')
          wx.removeStorageSync('user')
          this.setData({ user: null, isLoggedIn: false, stats: { assets: 0, favorites: 0, appointments: 0, leads: 0 } })
          wx.showToast({ title: '已退出', icon: 'none' })
        }
      }
    })
  },

  // 分享给朋友：分享小程序首页，避免把个人资料页转发出去
  onShareAppMessage() {
    return {
      title: '宅基点 · 农村闲置资源与大宗项目',
      path: '/pages/index/index'
    }
  },

  // 分享到朋友圈：微信只支持分享当前页面，分享后以单页模式打开
  onShareTimeline() {
    return {
      title: '宅基点 · 农村闲置资源与大宗项目'
    }
  }
})
