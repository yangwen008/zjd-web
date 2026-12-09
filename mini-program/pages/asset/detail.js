// pages/asset/detail.js — 资产详情页（完整版，对齐H5）
const app = getApp()

Page({
  data: {
    asset: {},
    images: [],
    mediaList: [],
    currentMedia: 0,
    isFav: false,
    badge: '',
    badgeClass: '',
    transferLabel: '',
    transferColor: '',
    priceText: '',
    areaText: '',
    leaseText: '',
    typeText: '',
    distanceText: '',
    distanceKmText: '',
    locationText: '',
    descText: '',
    certInfo: null,
    infraItems: [],
    envItems: [],
    transportInfo: null,
    professionals: [],
    similarAssets: [],
    pubInitial: '?',
    pubRoleText: '',
    statusText: '',
    isPublicAsset: true,
    investEnabled: false,
    investInfo: null,
    showAppt: false,
    apptPhone: '',
    apptFocused: false,
    showContact: false,
    contactName: '',
    contactPhone: '',
    contactHasValue: false,
    contactCanCall: false
  },

  onLoad(options) {
    this.assetId = options.id
    this.loadAsset()
    this.checkFavorite()
  },

  async loadAsset() {
    try {
      let asset = null
      const publicRes = await app.request({ url: '/api/assets/' + this.assetId }).catch(() => null)
      if (publicRes && publicRes.success && publicRes.data) asset = publicRes.data

      // 自己的待审核/已拒绝资产不能走公开 approved-only 接口，回退到我的资产单条查询
      if (!asset && app.globalData.token) {
        const ownerRes = await app.request({ url: '/api/dashboard/assets?id=' + this.assetId }).catch(() => null)
        if (ownerRes && ownerRes.success && ownerRes.data) asset = ownerRes.data
      }

      if (!asset) {
        wx.showToast({ title: '资产不存在或无权查看', icon: 'none' })
        return
      }
      const images = this.parseImages(asset.images)
      const loc = app.globalData.location

      // 距离
      let distanceText = '--'
      let distanceKmText = ''
      if (asset.gps_lat && asset.gps_lng && loc.latitude) {
        const km = this.calcDistance(loc.latitude, loc.longitude, asset.gps_lat, asset.gps_lng)
        distanceText = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
        distanceKmText = km.toFixed(1) + ' 公里'
      }

      // 权证信息
      let certInfo = null
      if (asset.cert_info) {
        try {
          const ci = JSON.parse(asset.cert_info)
          certInfo = [
            ci.ownership_type && { label: '权属类型', value: ci.ownership_type },
            ci.cert_type && { label: '权证类型', value: ci.cert_type },
            { label: '确权状态', value: asset.certification === 'certified' ? '已确权' : asset.certification === 'pending' ? '待确权' : '未确权' }
          ].filter(Boolean)
        } catch (e) {}
      }

      // 基建/环境没有真实填报时显示待补充，避免把默认值当成真实资产信息
      let infraItems = [{ icon: '📌', label: '基建配套', enabled: false, status: '待发布方补充' }]
      let envItems = [{ icon: '🌿', label: '环境指标', value: '待发布方补充' }]
      if (asset.infra_details) {
        try {
          const parsed = JSON.parse(asset.infra_details)
          if (parsed.infra && Array.isArray(parsed.infra) && parsed.infra.length > 0) {
            infraItems = parsed.infra.map(item => ({
              ...item,
              enabled: item.enabled !== false
            }))
          }
          // 与 H5 详情页解析逻辑对齐：优先展示真实填报的环境指标
          if (parsed.env && Array.isArray(parsed.env) && parsed.env.length > 0) {
            envItems = parsed.env.map(item => ({
              icon: item.icon || '📌',
              label: item.label || '',
              value: item.value || ''
            }))
          }
        } catch (e) {}
      }

      // 交通信息
      let transportInfo = null
      if (asset.transport_info) {
        try {
          const ti = typeof asset.transport_info === 'string' ? JSON.parse(asset.transport_info) : asset.transport_info
          const items = [
            ti.highway && { icon: '🚗', label: '距高速出口', value: ti.highway },
            ti.rail && { icon: '🚄', label: '距高铁站', value: ti.rail },
            ti.airport && { icon: '✈️', label: '距机场', value: ti.airport },
            ti.bus && { icon: '🚌', label: '公交', value: ti.bus },
            ti.metro && { icon: '🚇', label: '地铁', value: ti.metro }
          ].filter(Boolean)
          if (items.length > 0) transportInfo = items
        } catch (e) {}
      }

      // 参投信息
      let investInfo = null
      if (asset.invest_enabled) {
        investInfo = {
          totalShares: asset.invest_total_shares || 0,
          sharePrice: asset.invest_share_price || 0,
          minShares: asset.invest_min_shares || 1,
          soldShares: asset.invest_sold_shares || 0,
          progress: asset.invest_total_shares ? Math.round((asset.invest_sold_shares / asset.invest_total_shares) * 100) : 0
        }
      }

      const pubRoleMap = {
        'project_publisher': '交易所/机构', 'broker': '认证合伙人',
        'village_org': '村集体', 'admin': '平台运营'
      }

      const transferMap = { lease: { label: '租赁', color: '#2e7d32' }, transfer: { label: '转让', color: '#1565c0' }, grant: { label: '出让', color: '#e65100' }, cooperation: { label: '合作', color: '#7b1fa2' }, equity: { label: '入股', color: '#c62828' } }
      const tt = transferMap[asset.transfer_type] || transferMap.lease

      // 合并视频+图片到一个轮播（视频排第一）
      const mediaList = []
      if (asset.video_url) {
        let vUrl = asset.video_url
        if (!vUrl.startsWith('http')) {
          vUrl = app.globalData.baseUrl + (vUrl.startsWith('/') ? '' : '/') + vUrl
        }
        mediaList.push({ src: vUrl, isVideo: true })
      }
      images.forEach(img => mediaList.push({ src: img, isVideo: false }))

      this.setData({
        asset, images, mediaList,
        badge: this.getBadge(asset),
        badgeClass: this.getBadgeClass(asset),
        transferLabel: tt.label,
        transferColor: tt.color,
        priceText: app.formatAssetPrice(asset.price_year, asset.price_unit, asset.price_total),
        areaText: app.formatAssetArea(asset.area_mu, asset.area_unit) || '--',
        leaseText: asset.lease_years ? asset.lease_years + '年' : '--',
        typeText: asset.asset_type || '--',
        distanceText,
        distanceKmText,
        locationText: [asset.province, asset.city, asset.district, asset.address].filter(Boolean).join(' '),
        descText: (asset.description || '').replace(/<[^>]*>/g, '').substring(0, 300),
        certInfo,
        infraItems,
        envItems,
        transportInfo,
        investEnabled: !!asset.invest_enabled,
        investInfo,
        statusText: asset.status === 'approved' ? '' : ({ pending: '审核中', rejected: '已拒绝', banned: '已下架' }[asset.status] || asset.status),
        isPublicAsset: asset.status === 'approved',
        pubInitial: (asset.publisher_name || '平').charAt(0),
        pubRoleText: pubRoleMap[asset.publisher_role] || '个人发布'
      })
      // 记录浏览历史（“看过”列表的数据来源）
      this.saveHistory(asset)
      // 加载交易保障服务商
      if (asset.province) this.loadProfessionals(asset.province, asset.city)
      // 加载相似推荐
      this.loadSimilar(asset)
    } catch (e) {
      wx.showToast({ title: '加载失败', icon: 'none' })
    }
  },

  async loadProfessionals(province, city) {
    try {
      // 按类型各取1条
      const types = ['notary', 'lawyer', 'fengshui']
      const iconMap = { notary: '📋', lawyer: '⚖️', fengshui: '🏔️' }
      const labelMap = { notary: '公证服务', lawyer: '法律服务', fengshui: '风水勘察' }
      const results = await Promise.all(
        types.map(t => app.request({ url: '/api/professionals?province=' + encodeURIComponent(province) + '&type=' + t + '&limit=1' }))
      )
      const all = []
      results.forEach((res, i) => {
        if (res.success && res.data && res.data.length > 0) {
          const p = res.data[0]
          all.push({ ...p, icon: iconMap[types[i]], label: labelMap[types[i]] })
        }
      })
      this.setData({ professionals: all })
    } catch (e) {}
  },

  async loadSimilar(asset) {
    try {
      let url = '/api/assets?limit=3&sort=views'
      if (asset.province) url += '&province=' + encodeURIComponent(asset.province)
      const res = await app.request({ url })
      if (res.success && res.data) {
        const similar = res.data
          .filter(a => a.id !== asset.id)
          .slice(0, 3)
          .map(a => ({
            ...a,
            firstImage: app.getFirstImage(a.images),
            priceText: app.formatAssetPrice(a.price_year, a.price_unit, a.price_total)
          }))
        this.setData({ similarAssets: similar })
      }
    } catch (e) {}
  },
    async checkFavorite() {
    if (!app.globalData.token) return
    try {
      const res = await app.request({ url: '/api/dashboard/favorites' })
      if (res.success && res.data) {
        this.setData({ isFav: res.data.some(f => f.id == this.assetId || f.asset_id == this.assetId) })
      }
    } catch (e) {}
  },

  async toggleFav() {
    if (!app.globalData.token) { wx.navigateTo({ url: '/pages/login/index' }); return }
    try {
      const res = await app.request({ url: '/api/dashboard/favorites', method: 'POST', data: { assetId: parseInt(this.assetId) } })
      if (res.success) {
        const favorited = typeof res.favorited === 'boolean' ? res.favorited : !this.data.isFav
        this.setData({ isFav: favorited })
        wx.showToast({ title: favorited ? '已收藏' : '已取消', icon: 'none' })
      } else {
        wx.showToast({ title: res.error || '操作失败', icon: 'none' })
      }
    } catch (e) {}
  },

  parseImages(imagesJson) {
    if (!imagesJson) return ['/static/logo.png']
    try {
      const arr = JSON.parse(imagesJson)
      if (!Array.isArray(arr) || arr.length === 0) return ['/static/logo.png']
      return arr.map(item => {
        let url = (typeof item === 'object') ? (item.thumb || item.url) : item
        if (!url) return '/static/logo.png'
        if (url.startsWith('/api/images/') || url.startsWith('api/images/')) return app.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
        if (url.startsWith('http')) return url
        return app.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
      })
    } catch (e) { return ['/static/logo.png'] }
  },

  getBadge(item) {
    if (item.source_site) return '第三方'
    if (item.publisher_role === 'project_publisher') return '交易所'
    if (item.source_type === 'official') return '官方'
    if (item.source_type === 'village') return '村委'
    return '个人'
  },
  getBadgeClass(item) {
    return { '官方': 'tag-official', '村委': 'tag-village', '交易所': 'tag-exchange', '第三方': 'tag-third' }[this.getBadge(item)] || 'tag-personal'
  },

  calcDistance(lat1, lng1, lat2, lng2) {
    const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLng = (lng2-lng1)*Math.PI/180
    const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  },

  saveHistory(asset) {
    let history = wx.getStorageSync('viewHistory') || []
    history = history.filter(h => h.id !== asset.id)
    history.unshift({ id: asset.id, title: asset.title, images: asset.images, price_year: asset.price_year, province: asset.province, city: asset.city, district: asset.district, viewedAt: Date.now() })
    if (history.length > 50) history = history.slice(0, 50)
    wx.setStorageSync('viewHistory', history)
  },

  onMediaChange(e) { this.setData({ currentMedia: e.detail.current }) },
  previewImage(e) { wx.previewImage({ urls: this.data.images, current: e.currentTarget.dataset.src }) },
  goBack() { wx.navigateBack() },
  goPublisher() {
    const userId = this.data.asset && this.data.asset.user_id
    if (!userId) {
      wx.showToast({ title: '暂无发布者资料', icon: 'none' })
      return
    }
    wx.navigateTo({ url: '/pages/publisher/detail/detail?id=' + userId })
  },
  goProf(e) { wx.navigateTo({ url: '/pages/services/detail/detail?id=' + e.currentTarget.dataset.id }) },
  goSimilar(e) { wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id }) },

  openMap() {
    const a = this.data.asset
    if (a.gps_lat && a.gps_lng) {
      wx.openLocation({ latitude: a.gps_lat, longitude: a.gps_lng, name: a.title, address: this.data.locationText })
    } else {
      wx.showToast({ title: '暂无定位信息', icon: 'none' })
    }
  },

  bookAppointment() {
    if (!app.globalData.token) { wx.navigateTo({ url: '/pages/login/index' }); return }
    this.setData({ showAppt: true, apptPhone: '', apptFocused: false })
  },

  noop() {},
  closeAppt() { this.setData({ showAppt: false }) },
  onApptFocus() { this.setData({ apptFocused: true }) },
  onApptPhone(e) { this.setData({ apptPhone: e.detail.value }) },

  async submitAppt() {
    const user = app.globalData.user || {}
    const phone = (this.data.apptPhone || '').trim() || user.phone || ''
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' }); return
    }
    try {
      const r = await app.request({
        url: '/api/appointments', method: 'POST',
        data: {
          assetId: parseInt(this.assetId),
          contactName: user.nickname || '微信用户',
          contactPhone: phone
        }
      })
      if (r.success) {
        this.setData({ showAppt: false })
        wx.showToast({ title: '预约成功', icon: 'success' })
      } else {
        wx.showToast({ title: r.error || '预约失败', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '预约失败，请重试', icon: 'none' })
    }
  },

  // 参投认购
  investAsset() {
    if (!app.globalData.token) { wx.navigateTo({ url: '/pages/login/index' }); return }
    const info = this.data.investInfo
    if (!info) return
    wx.showModal({
      title: '参投认购',
      content: `每份¥${info.sharePrice}万，最低${info.minShares}份起投，已认购${info.soldShares}/${info.totalShares}份`,
      editable: true,
      placeholderText: '请输入认购份数',
      success: async (res) => {
        if (res.confirm && res.content) {
          const shares = parseInt(res.content)
          if (isNaN(shares) || shares < info.minShares) {
            wx.showToast({ title: '份数不能低于' + info.minShares + '份', icon: 'none' }); return
          }
          try {
            const r = await app.request({
              url: '/api/invest', method: 'POST',
              data: { assetId: parseInt(this.assetId), assetType: 'asset', shares }
            })
            if (r.success) wx.showToast({ title: '认购成功', icon: 'success' })
            else wx.showToast({ title: r.error || '认购失败', icon: 'none' })
          } catch (e) {}
        }
      }
    })
  },

  shareAsset() {
    wx.setClipboardData({ data: 'https://z.zjd.cn/asset/' + this.assetId, success: () => wx.showToast({ title: '链接已复制', icon: 'none' }) })
  },

  unlockContact() {
    if (!app.globalData.token) { wx.navigateTo({ url: '/pages/login/index' }); return }
    wx.showModal({
      title: '查看联系方式', content: '解锁后可查看发布者的联系电话',
      success: async (res) => {
        if (!res.confirm) return
        try {
          const r = await app.request({ url: '/api/unlock', method: 'POST', data: { assetId: parseInt(this.assetId) } })
          if (r.success && r.data) {
            const phone = (r.data.contact_phone || '').trim()
            const normalizedPhone = phone.replace(/[^\d+]/g, '')
            const contactCanCall = /^[0-9+\-\s()]{5,24}$/.test(phone) && /^\+?\d{5,15}$/.test(normalizedPhone)
            this.setData({
              showContact: true,
              contactName: r.data.contact_name || '发布者',
              contactPhone: phone || '未提供',
              contactHasValue: !!phone,
              contactCanCall
            })
          } else {
            wx.showToast({ title: r.error || '联系方式获取失败', icon: 'none' })
          }
        } catch (e) {
          wx.showToast({ title: '网络异常，请稍后重试', icon: 'none' })
        }
      }
    })
  },

  closeContact() {
    this.setData({ showContact: false })
  },

  copyContact() {
    if (!this.data.contactHasValue) return
    wx.setClipboardData({
      data: this.data.contactPhone,
      success: () => wx.showToast({ title: '联系方式已复制', icon: 'none' })
    })
  },

  callContact() {
    if (!this.data.contactCanCall) return
    const phoneNumber = this.data.contactPhone.replace(/[^\d+]/g, '')
    wx.makePhoneCall({ phoneNumber })
  },

  // 分享标题：标题 + 面积 + 年限 + 价格（+ 首图）
  buildShareTitle() {
    const a = this.data.asset || {}
    const parts = [a.title, this.data.areaText, this.data.leaseText, this.data.priceText].filter(Boolean)
    return parts.join(' ｜ ') || '农村优质资源推荐'
  },

  onShareAppMessage() {
    return {
      title: this.buildShareTitle(),
      path: '/pages/asset/detail?id=' + this.assetId,
      imageUrl: this.data.images[0] || ''
    }
  },

  onShareTimeline() {
    return {
      title: this.buildShareTitle(),
      query: 'id=' + this.assetId,
      imageUrl: this.data.images[0] || ''
    }
  }
})
