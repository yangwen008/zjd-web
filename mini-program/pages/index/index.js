// pages/index/index.js — 首页（美团风格双列瀑布流）
const app = getApp()

// 金刚区顺序：农房排第一；4-5 字长名（养殖用地/集体建设用地/国有建设用地）安排到第一页第二排，避免挤占第一排
const KINGKONG_TYPE_ORDER = [
  '农房', '耕地', '林地', '果园',
  '养殖用地', '集体建设用地', '国有建设用地', '荒山',
  '水域', '林盘', '古村落', '民宿群',
  '厂房', '商铺', '商业'
]
const KINGKONG_PAGE_SIZE = 8 // 每页 4 列 × 2 排

const BASE_ASSET_TYPES = app.assetConfig.ASSET_TYPES.map((t, i) => ({
  type: t.value,
  icon: t.icon,
  label: t.value,
  bg: ['#fff3e0', '#f1f8e9', '#fce4ec', '#e0f7fa', '#e8f5e9', '#fff8e1', '#e8eaf6', '#efebe9', '#e3f2fd', '#ede7f6', '#fbe9e7', '#e0f2f1', '#fff8e1', '#f3e5f5', '#e8f5e9'][i % 15]
}))

const SERVICE_ENTRIES = [
  { path: '/pages/services/index/index', icon: '🛡️', label: '服务', bg: '#ede7f6' },
  { path: '/pages/broker/list/list', icon: '🤝', label: '合伙人', bg: '#e8eaf6' },
  { path: '/pages/bulk/list/list', icon: '🏢', label: '大宗', bg: '#fff8e1' },
  { path: '/pages/region/region', icon: '🔥', label: '热门', bg: '#fbe9e7' }
]

// 按顺序表整理类型 → 拼接服务入口 → 每页 8 个分页（共 3 页）
function buildKingkongPages(types, services) {
  const ordered = KINGKONG_TYPE_ORDER
    .map(v => types.find(t => t.type === v))
    .filter(Boolean)
  // 兜底：配置新增但顺序表未列出的类型，追加到末尾
  types.forEach(t => { if (KINGKONG_TYPE_ORDER.indexOf(t.type) < 0) ordered.push(t) })
  const entries = ordered
    .map(t => ({ key: 'type-' + t.type, kind: 'type', type: t.type, icon: t.icon, label: t.label, bg: t.bg }))
    .concat(services.map(s => ({ key: 'page-' + s.path, kind: 'page', url: s.path, icon: s.icon, label: s.label, bg: s.bg })))
  // 运营要求：荒山与合伙人互换位置（荒山移到第三页首位，合伙人补到第一页第二排末位）
  const iHill = entries.findIndex(e => e.type === '荒山')
  const iPartner = entries.findIndex(e => e.url === '/pages/broker/list/list')
  if (iHill >= 0 && iPartner >= 0) {
    const tmp = entries[iHill]
    entries[iHill] = entries[iPartner]
    entries[iPartner] = tmp
  }
  // 运营要求：养殖用地/集体建设用地/国有建设用地 与 服务/大宗/热门 两组整体互换位置
  const GROUP_TYPES = ['养殖用地', '集体建设用地', '国有建设用地']
  const GROUP_SERVICES = ['/pages/services/index/index', '/pages/bulk/list/list', '/pages/region/region'] // 服务/大宗/热门
  const idxTypes = GROUP_TYPES.map(v => entries.findIndex(e => e.type === v)).filter(i => i >= 0)
  const idxServices = GROUP_SERVICES.map(u => entries.findIndex(e => e.url === u)).filter(i => i >= 0)
  const swapCount = Math.min(idxTypes.length, idxServices.length)
  for (let k = 0; k < swapCount; k++) {
    const tmp = entries[idxTypes[k]]
    entries[idxTypes[k]] = entries[idxServices[k]]
    entries[idxServices[k]] = tmp
  }
  const pages = []
  for (let i = 0; i < entries.length; i += KINGKONG_PAGE_SIZE) {
    pages.push(entries.slice(i, i + KINGKONG_PAGE_SIZE))
  }
  return pages
}

Page({
  data: {
    locationText: '定位中...',
    homeSearchKeyword: '',
    // 金刚区分页数据（3 页，每页 8 格），顺序见 KINGKONG_TYPE_ORDER
    kingkongPages: buildKingkongPages(BASE_ASSET_TYPES, SERVICE_ENTRIES),
    assets: [],
    leftCol: [],
    rightCol: [],
    loading: true,
    locating: true,
    loadError: false,
    noMore: false,
    page: 1,
    showCityPicker: false,
    provinces: [],
    municipalities: [
      { label: '北京', name: '北京市' },
      { label: '天津', name: '天津市' },
      { label: '上海', name: '上海市' },
      { label: '重庆', name: '重庆市' }
    ],
    selectedCity: '',
    cities: [],
    citiesLoading: false
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 0 })
    }
    // 从搜索页返回时清空搜索框（避免残留旧关键词）
    this.setData({ homeSearchKeyword: '' })
    // onLoad 之后的首次 onShow 不重复请求，避免和首屏加载打架
    if (!this._shownOnce) { this._shownOnce = true; return }
    const loc = app.globalData.location
    if (loc.province && loc.province !== this._lastProvince) {
      this._lastProvince = loc.province
      this.updateLocation()
      this.loadAssets(true)
    }
  },

  onLoad() {
    this._lastProvince = app.globalData.location.province || ''
    this.loadDataWithLocation()
  },

  loadDataWithLocation() {
    const loc = app.globalData.location
    // 有缓存定位：立即加载，不再等 GPS
    if (loc.province) {
      this.setData({ locating: false })
      this.updateLocation()
      this.loadAssets(true)
    } else if (app.globalData.locationDone) {
      // 定位流程已结束（失败/拒绝）：直接按全国加载
      this.setData({ locating: false })
      this.updateLocation()
      this.loadAssets(true)
    }
    // 注册定位回调：GPS/反查回来时，地区变化才刷新，避免重复请求
    app.locationReadyCallback = () => this.onLocationReady()
    // 无缓存且定位未结束时才需要兜底：8 秒仍没结果就按全国加载
    if (!loc.province && !app.globalData.locationDone) {
      this._locTimer = setTimeout(() => {
        app.locationReadyCallback = null
        this.setData({ locating: false })
        this.updateLocation()
        this.loadAssets(true)
      }, 8000)
    }
  },

  onLocationReady() {
    if (this._locTimer) { clearTimeout(this._locTimer); this._locTimer = null }
    const nextProvince = app.globalData.location.province || ''
    this.setData({ locating: false })
    this.updateLocation()
    // 首次加载失败（如定位失败走全国）或地区变化时才重新请求
    if (!this._dataLoaded || nextProvince !== this._lastProvince) {
      this._lastProvince = nextProvince
      this.loadAssets(true)
    }
  },

  onUnload() {
    if (this._locTimer) clearTimeout(this._locTimer)
    app.locationReadyCallback = null
  },

  updateLocation() {
    const loc = app.globalData.location
    const province = (loc.province || '').replace(/(省|市)$/, '')
    const city = (loc.city || '').replace(/市$/, '')
    if (city && city !== province) {
      this.setData({ locationText: province + '·' + city })
    } else if (province) {
      // 直辖市省市同名，只显示一次，避免出现「北京·北京」
      this.setData({ locationText: province })
    } else {
      // 用户拒绝定位或定位失败：显示"全国"，数据接口不加 province 即返回全国
      this.setData({ locationText: '全国' })
    }
  },



  async loadAssets(reset) {
    // 请求中又来了一次刷新：记下来，等当前请求结束后补一次，避免丢更新
    if (this._requesting) {
      this._pendingReset = reset
      return
    }
    this._requesting = true
    if (reset) {
      this.setData({ page: 1, noMore: false, assets: [] })
    }
    this.setData({ loading: true, loadError: false })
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
            priceText: app.formatAssetPrice(item.price_year, item.price_unit, item.price_total),
            areaText: app.formatAssetArea(item.area_mu, item.area_unit),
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
        this._dataLoaded = true
      }
    } catch (e) {
      this.setData({ loadError: true })
    }
    finally {
      this._requesting = false
      this.setData({ loading: false })
      wx.stopPullDownRefresh()
      // 处理请求期间被合并掉的刷新
      if (this._pendingReset !== undefined) {
        const pending = this._pendingReset
        this._pendingReset = undefined
        this.loadAssets(pending)
      }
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
    this._lastProvince = province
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
    this._lastProvince = app.globalData.location.province || ''
    this.updateLocation()
    this.setData({ showCityPicker: false, selectedCity: '' })
    this.loadAssets(true)
  },

  // 直辖市：省市同名，直接按「北京市/天津市/上海市/重庆市」定位
  selectMunicipality(e) {
    const name = e.currentTarget.dataset.name
    app.globalData.location.province = name
    app.globalData.location.city = name
    app.globalData.location.district = ''
    this._lastProvince = name
    this.updateLocation()
    this.setData({ showCityPicker: false, selectedCity: '', cities: [] })
    this.loadAssets(true)
  },

  async showCities(e) {
    const province = e.currentTarget.dataset.name
    this.setData({ selectedCity: province, citiesLoading: true, cities: [] })
    try {
      const res = await app.request({ url: '/api/regions?level=city&province=' + encodeURIComponent(province) })
      if (res.success && res.data && res.data.length > 0) {
        // 直辖市只有一个同名「市」，直接选中，避免出现只有一个选项的空列表
        if (res.data.length === 1 && res.data[0].name === province) {
          this.setData({ citiesLoading: false })
          this.selectMunicipality(e)
          return
        }
        this.setData({ cities: res.data, citiesLoading: false })
      } else {
        // 该省份没有城市数据，直接选中该省份
        this.setData({ citiesLoading: false })
        this.selectProvince(e)
      }
    } catch (e) {
      this.setData({ citiesLoading: false })
      console.error('showCities error:', e)
      wx.showToast({ title: '加载城市失败', icon: 'none' })
    }
  },
  onPullDownRefresh() { this.loadAssets(true) },
  retryLoad() { this.loadAssets(true) },
  onReachBottom() { if (!this.data.noMore) this.loadAssets(false) },

  onShareAppMessage() {
    const first = (this.data.assets && this.data.assets[0]) || {}
    return {
      title: '宅基点 · 农村闲置资源与大宗项目',
      path: '/pages/index/index',
      imageUrl: first.firstImage || ''
    }
  },

  onShareTimeline() {
    const first = (this.data.assets && this.data.assets[0]) || {}
    return {
      title: '宅基点 · 农村闲置资源与大宗项目',
      imageUrl: first.firstImage || ''
    }
  },

  noop() {} // 阻止城市选择器点击穿透
})
