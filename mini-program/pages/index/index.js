// pages/index/index.js — 首页（美团风格双列瀑布流）
const app = getApp()

Page({
  data: {
    locationText: '定位中...',
    homeSearchKeyword: '',
    assetTypes: [
      { type: '林地', icon: '🌾', label: '林地', bg: '#fff3e0' },
      { type: '茶园', icon: '🌿', label: '茶园', bg: '#f1f8e9' },
      { type: '古宅', icon: '🏡', label: '古宅', bg: '#fce4ec' },
      { type: '种植', icon: '🌱', label: '种植', bg: '#e0f7fa' },
      { type: '集体建设用地', icon: '🏗️', label: '集体建设', bg: '#fff3e0' },
      { type: '国有建设用地', icon: '🏛️', label: '国有建设', bg: '#e8eaf6' },
      { type: '集体经营性建设用地', icon: '🏭', label: '经营性', bg: '#fff8e1' },
      { type: '养殖用地', icon: '🐟', label: '养殖', bg: '#e0f7fa' },
      { type: '荒山', icon: '⛰️', label: '荒山', bg: '#efebe9' },
      { type: '水域', icon: '🌊', label: '水域', bg: '#e3f2fd' },
      { type: '厂房', icon: '🏭', label: '厂房', bg: '#e3f2fd' },
      { type: '宅基地', icon: '🏠', label: '宅基地', bg: '#e8f5e9' }
    ],
    serviceEntries: [
      { path: '/pages/services/index/index', icon: '🛡️', label: '服务', bg: '#ede7f6' },
      { path: '/pages/broker/list/list', icon: '🤝', label: '合伙人', bg: '#e8eaf6' },
      { path: '/pages/bulk/list/list', icon: '🏢', label: '大宗', bg: '#fff8e1' },
      { path: '/pages/region/region', icon: '🔥', label: '热门', bg: '#fbe9e7' }
    ],
    assets: [],
    leftCol: [],
    rightCol: [],
    loading: false,
    noMore: false,
    page: 1,
    showCityPicker: false,
    provinces: [],
    selectedCity: '',
    cities: []
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 0 })
    }
    // 从搜索页返回时清空搜索框（避免残留旧关键词）
    this.setData({ homeSearchKeyword: '' })
    const loc = app.globalData.location
    if (loc.province && loc.province !== this._lastProvince) {
      this._lastProvince = loc.province
      this.updateLocation()
      this.loadAssets(true)
    }
  },

  onLoad() {
    this.loadDataWithLocation()
  },

    loadDataWithLocation() {
    const loc = app.globalData.location
    if (loc.province) {
      this.updateLocation()
      this.loadAssets(true)
      return
    }
    // 定位还没好：注册回调，app.js 定位流程结束（成功/失败/拒绝）后通知
    app.locationReadyCallback = () => {
      // 定位出结果了：清掉兜底 timer，按定位结果加载（成功=本地，失败/拒绝=全国）
      if (this._locTimer) { clearTimeout(this._locTimer); this._locTimer = null }
      this.updateLocation()
      this.loadAssets(true)
    }
    // 兜底：8秒定位仍未返回才强制加载（GPS 正常 3-5秒出结果，8秒足以覆盖），
    // 兜底触发后取消监听，避免定位后来又把全国数据覆盖成本地（造成跳动）
    this._locTimer = setTimeout(() => {
      app.locationReadyCallback = null
      this.updateLocation()
      this.loadAssets(true)
    }, 8000)
  },
    onUnload() {
    if (this._locTimer) clearTimeout(this._locTimer)
    app.locationReadyCallback = null
  },

  updateLocation() {
    const loc = app.globalData.location
    if (loc.city) {
      this.setData({ locationText: loc.province.replace(/省|市/g, '') + '·' + loc.city.replace(/市/g, '') })
    } else if (loc.province) {
      this.setData({ locationText: loc.province.replace(/省|市/g, '') })
    } else {
      // 用户拒绝定位或定位失败：显示"全国"，数据接口不加 province 即返回全国
      this.setData({ locationText: '全国' })
    }
  },



  async loadAssets(reset) {
    if (this.data.loading) return
    if (reset) {
      this.setData({ page: 1, noMore: false, assets: [] })
    }
    this.setData({ loading: true })
    try {
      const loc = app.globalData.location
      let url = '/api/assets?page=' + this.data.page + '&limit=10&sort=views'
      if (loc.province) url += '&province=' + encodeURIComponent(loc.province)
      const res = await app.request({ url })
      if (res.success && res.data) {
        const newAssets = res.data.map(item => {
          const loc = app.globalData.location
          let distanceText = ''
          if (item.gps_lat && item.gps_lng && loc.latitude) {
            const km = this.calcDistance(loc.latitude, loc.longitude, item.gps_lat, item.gps_lng)
            distanceText = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
          }
          const views = item.views || 0
          const viewsText = views >= 10000 ? (views / 10000).toFixed(1) + 'w' : views >= 1000 ? (views / 1000).toFixed(1) + 'k' : views > 0 ? views + '' : ''
          return {
            ...item,
            title: item.title || '未命名资产',
            descText: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 30) : '',
            firstImage: this.getFirstImage(item.images),
            priceText: item.price_year ? '¥' + item.price_year + '万/年起' : '价格面议',
            areaText: item.area_mu ? item.area_mu + '亩' : '-',
            locationText: [item.city, item.district].filter(Boolean).join('·') || item.province || '全国',
            badge: this.getBadge(item),
            transferLabel: this.getTransferLabel(item.transfer_type),
            transferColor: this.getTransferColor(item.transfer_type),
            distanceText,
            viewsText
          }
        })
        const allAssets = reset ? newAssets : this.data.assets.concat(newAssets)
        // 分左右两列
        const leftCol = []
        const rightCol = []
        allAssets.forEach((item, i) => {
          if (i % 2 === 0) leftCol.push(item)
          else rightCol.push(item)
        })
        this.setData({
          assets: allAssets,
          leftCol,
          rightCol,
          page: this.data.page + 1,
          noMore: newAssets.length < 10
        })
      }
    } catch (e) {}
    finally {
      this.setData({ loading: false })
      wx.stopPullDownRefresh()
    }
  },

  calcDistance(lat1, lng1, lat2, lng2) {
    const R = 6371
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLng = (lng2 - lng1) * Math.PI / 180
    const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
      Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
      Math.sin(dLng/2) * Math.sin(dLng/2)
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  },

  getFirstImage(imagesJson) {
    if (!imagesJson) return '/static/logo.png'
    try {
      const arr = JSON.parse(imagesJson)
      if (Array.isArray(arr) && arr.length > 0) {
        const first = arr[0]
        let url = (typeof first === 'object' ? (first.thumb || first.url) : first) || ''
        if (!url) return '/static/logo.png'
        // R2 路径需要加代理前缀
        if (url.startsWith('/api/images/') || url.startsWith('api/images/')) {
          return 'https://z.zjd.cn' + (url.startsWith('/') ? '' : '/') + url
        }
        // 已经是完整URL
        if (url.startsWith('http')) return url
        // 其他相对路径
        return 'https://z.zjd.cn' + (url.startsWith('/') ? '' : '/') + url
      }
    } catch (e) {}
    return '/static/logo.png'
  },

  getBadge(item) {
    if (item.source_site) return '第三方'
    if (item.publisher_role === 'project_publisher') return '交易所'
    if (item.source_type === 'official') return '官方'
    if (item.source_type === 'village') return '村委'
    return '个人'
  },

  getTransferLabel(type) {
    const map = { lease: '租赁', transfer: '转让', grant: '出让', cooperation: '合作', equity: '入股' }
    return map[type] || ''
  },

  getTransferColor(type) {
    const map = { lease: '#2e7d32', transfer: '#1565c0', grant: '#e65100', cooperation: '#7b1fa2', equity: '#c62828' }
    return map[type] || ''
  },

  goSearch() {
    // 标记"查看全部"入口：到 search 页显示全部资产（不按省份过滤）
    app.globalData._showAll = true
    wx.switchTab({ url: '/pages/search/search' })
  },
  // 顶栏搜索框：就地输入，回车才跳转 search 页
  onHomeSearchInput(e) {
    this.setData({ homeSearchKeyword: e.detail.value })
  },
  onHomeSearchConfirm() {
    const kw = this.data.homeSearchKeyword.trim()
    if (!kw) return
    app.globalData._openSearchKeyword = kw
    wx.switchTab({ url: '/pages/search/search' })
  },
  goFilter(e) {
    // tabBar页面不能用navigateTo，用全局变量+switchTab
    app.globalData._filterType = e.currentTarget.dataset.type
    app.globalData._filterSource = ''
    app.globalData._filterFallback = true
    wx.switchTab({ url: '/pages/search/search' })
  },
  goPage(e) { wx.navigateTo({ url: e.currentTarget.dataset.url }) },
  goAsset(e) { wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id }) },
  // 城市切换
  chooseCity() {
    this.setData({ showCityPicker: true })
    if (this.data.provinces.length === 0) this.loadProvinces()
  },

  closeCityPicker() {
    this.setData({ showCityPicker: false })
  },

  async loadProvinces() {
    try {
      const res = await app.request({ url: '/api/regions?level=province' })
      if (res.success && res.data && res.data.length > 0) {
        this.setData({ provinces: res.data })
      } else {
        console.warn('loadProvinces: empty data', res)
        wx.showToast({ title: '加载省份失败', icon: 'none' })
      }
    } catch (e) {
      console.error('loadProvinces error:', e)
      wx.showToast({ title: '网络异常', icon: 'none' })
    }
  },

  selectProvince(e) {
    const province = e.currentTarget.dataset.name
    app.globalData.location.province = province
    app.globalData.location.city = ''
    this.updateLocation()
    this.setData({ showCityPicker: false, selectedCity: '' })
    this.loadAssets(true)
  },

  selectCity(e) {
    const city = e.currentTarget.dataset.name
    if (!city) {
      // 点击「← 返回省份」，回到省份列表
      this.setData({ selectedCity: '' })
      return
    }
    // 更新全局定位（同时设置省份）
    app.globalData.location.city = city
    if (this.data.selectedCity) {
      app.globalData.location.province = this.data.selectedCity
    }
    this.updateLocation()
    this.setData({ showCityPicker: false, selectedCity: '' })
    this.loadAssets(true)
  },

  async showCities(e) {
    const province = e.currentTarget.dataset.name
    this.setData({ selectedCity: province })
    try {
      const res = await app.request({ url: '/api/regions?level=city&province=' + encodeURIComponent(province) })
      if (res.success && res.data && res.data.length > 0) {
        this.setData({ cities: res.data })
      } else {
        // 该省份没有城市数据，直接选中该省份
        this.selectProvince(e)
      }
    } catch (e) {
      console.error('showCities error:', e)
      wx.showToast({ title: '加载城市失败', icon: 'none' })
    }
  },
  onPullDownRefresh() { this.loadAssets(true) },
  onReachBottom() { if (!this.data.noMore) this.loadAssets(false) },
  noop() {} // 阻止城市选择器点击穿透
})
