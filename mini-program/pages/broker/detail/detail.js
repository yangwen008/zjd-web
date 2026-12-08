// pages/broker/detail/detail.js — 合伙人详情
const app = getApp()

Page({
  data: {
    broker: {},
    brokerAssets: [],
    peers: [],
    ratingLabel: '',
    goodRateText: '0%',
    specialtyList: []
  },

  onLoad(options) {
    this.brokerId = options.id
    this.loadBroker()
  },

  async loadBroker() {
    try {
      const res = await app.request({ url: '/api/brokers/' + this.brokerId })
      if (!res.success || !res.data) return
      const broker = res.data
      const ratingMap = { gold: '🥇 金牌合伙人', silver: '🥈 银牌合伙人', bronze: '🥉 铜牌合伙人' }

      let specialtyList = []
      try { if (broker.specialties) specialtyList = JSON.parse(broker.specialties) } catch (e) {}

      this.setData({
        broker,
        ratingLabel: ratingMap[broker.rating] || '合伙人',
        goodRateText: broker.good_rate ? Math.round(broker.good_rate * 100) + '%' : '0%',
        specialtyList
      })

      // 加载管辖资产
      this.loadBrokerAssets(broker)
      // 加载同城合伙人
      this.loadPeers(broker)
    } catch (e) {
      wx.showToast({ title: '加载失败', icon: 'none' })
    }
  },

  async loadBrokerAssets(broker) {
    try {
      let url = '/api/assets?limit=10&sort=newest'
      if (broker.province) url += '&province=' + encodeURIComponent(broker.province)
      const res = await app.request({ url })
      if (res.success && res.data) {
        const assets = res.data.map(a => ({
          ...a,
          firstImage: app.getFirstImage(a.images),
          priceText: app.formatAssetPrice(a.price_year, a.price_unit, a.price_total),
          locationText: [a.city, a.district].filter(Boolean).join('·') || a.province || ''
        }))
        this.setData({ brokerAssets: assets })
      }
    } catch (e) {}
  },

  async loadPeers(broker) {
    try {
      let url = '/api/brokers?limit=4&sort=show_count'
      if (broker.province) url += '&province=' + encodeURIComponent(broker.province)
      const res = await app.request({ url })
      if (res.success && res.data) {
        const ratingMap = { gold: '🥇', silver: '🥈', bronze: '🥉' }
        const peers = res.data.filter(b => b.id !== broker.id).slice(0, 4).map(b => ({
          ...b,
          ratingLabel: ratingMap[b.rating] || '🤝'
        }))
        this.setData({ peers })
      }
    } catch (e) {}
  },

  goAsset(e) { wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id }) },
  goPeer(e) { wx.redirectTo({ url: '/pages/broker/detail/detail?id=' + e.currentTarget.dataset.id }) },

  callBroker() {
    if (!app.globalData.token) { wx.navigateTo({ url: '/pages/login/index' }); return }
    const raw = this.data.broker.phone_encrypted || this.data.broker.phone || ''
    // 明文号（历史数据）直接拨打
    if (/^1[3-9]\d{9}$/.test(raw)) {
      wx.makePhoneCall({ phoneNumber: raw })
      return
    }
    // 加密/脱敏号：走 /api/unlock 解锁完整号码（assetType=broker，不入线索跟踪）
    wx.showLoading({ title: '获取联系方式' })
    app.request({
      url: '/api/unlock', method: 'POST',
      data: { assetId: parseInt(this.brokerId), assetType: 'broker' }
    }).then(res => {
      wx.hideLoading()
      const phone = res.success && res.data ? res.data.contact_phone : ''
      if (phone && /^1[3-9]\d{9}$/.test(phone)) {
        wx.makePhoneCall({ phoneNumber: phone })
      } else if (phone && phone !== '未提供') {
        // 非手机号格式（座机等）也尝试拨打
        wx.makePhoneCall({ phoneNumber: phone })
      } else {
        wx.showToast({ title: '暂无联系方式', icon: 'none' })
      }
    }).catch(() => {
      wx.hideLoading()
      wx.showToast({ title: '获取联系方式失败', icon: 'none' })
    })
  },

  onShareAppMessage() {
    const b = this.data.broker || {}
    return {
      title: (b.name || b.nickname || '合伙人') + '的主页 · 宅基点',
      path: '/pages/broker/detail/detail?id=' + this.brokerId
    }
  },

  onShareTimeline() {
    const b = this.data.broker || {}
    return {
      title: (b.name || b.nickname || '合伙人') + '的主页 · 宅基点',
      query: 'id=' + this.brokerId
    }
  }
})
