// pages/search/search.js — 搜索 + 看过/收藏 + 资产筛选
const app = getApp()

Page({
  data: {
    // 搜索模式
    searchMode: false,
    searchKeyword: '',
    searchAssets: [],
    autoFocus: false,
    // 搜索模式下的叠加筛选（对齐 PC 端：关键词+地区+类型可叠加）
    searchProvince: '',
    searchType: '',
    provinceOptions: ['全国'],
    provinceIndex: 0,
    typeOptions: ['全部类型', '宅基地', '林地', '厂房', '茶园', '古宅', '种植', '集体建设用地', '国有建设用地', '集体经营性建设用地', '养殖用地', '荒山', '水域'],
    typeIndex: 0,

    // 筛选模式
    filterMode: false,
    filterTitle: '',
    filterType: '',
    filterSource: '',
    sort: 'views',
    filterAssets: [],
    leftCol: [],
    rightCol: [],
    page: 1,
    noMore: false,

    // 看过/收藏模式
    activeTab: 'history',
    showFavorites: false, // 从「我的」页进入的收藏独立视图
    historyList: [],
    favList: [],
    filterAll: false,
    fallbackEnabled: false,
    fallbackApplied: false,
    fallbackNotice: '',

    loading: false
  },

  onLoad(options) {
    // 判断是筛选模式还是默认模式
    if (options.type || options.source) {
      this.setData({
        filterMode: true,
        filterType: options.type || '',
        filterSource: options.source || '',
        filterTitle: this.getTitle(options.type, options.source)
      })
      this.loadFilterAssets(true)
    }
    // 从首页跳过来带搜索关键词
    if (options.q) {
      this.setData({ searchKeyword: options.q, searchMode: true, autoFocus: false })
      this.loadSearchAssets(true)
    }
  },

  // ===== 搜索模式 =====
  onSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value })
  },

  doSearch() {
    const keyword = this.data.searchKeyword.trim()
    if (!keyword) {
      this.setData({ searchMode: false, searchAssets: [], leftCol: [], rightCol: [] })
      return
    }
    this.setData({ searchMode: true, filterMode: false })
    this.loadSearchAssets(true)
  },

  clearSearch() {
    this.setData({ searchKeyword: '', searchMode: false, searchAssets: [], leftCol: [], rightCol: [] })
  },

  // 从历史页头部点击搜索图标：进入搜索模式并聚焦
  openSearch() {
    // 默认按当前定位省搜索（若有），用户可切换为全国
    const loc = app.globalData.location
    const defaultProvince = loc.province || ''
    this.setData({
      searchMode: true, filterMode: false, showFavorites: false, autoFocus: true,
      searchAssets: [], leftCol: [], rightCol: [],
      searchProvince: defaultProvince,
      searchType: '',
      typeIndex: 0
    })
    this.ensureProvinceOptions(defaultProvince)
  },

  // 地区 picker 变更
  onProvinceChange(e) {
    const idx = Number(e.detail.value)
    const province = this.data.provinceOptions[idx]
    this.setData({ provinceIndex: idx, searchProvince: province === '全国' ? '' : province })
    if (this.data.searchKeyword) this.loadSearchAssets(true)
  },

  // 类型 picker 变更
  onTypeChange(e) {
    const idx = Number(e.detail.value)
    const type = this.data.typeOptions[idx]
    this.setData({ typeIndex: idx, searchType: type === '全部类型' ? '' : type })
    if (this.data.searchKeyword) this.loadSearchAssets(true)
  },

  // 拉省份列表（只拉一次），并保证当前定位省在选项里
  async ensureProvinceOptions(currentProvince) {
    let options = this.data.provinceOptions
    if (options.length === 1) {
      try {
        const res = await app.request({ url: '/api/regions?level=province' })
        if (res.success && res.data) {
          options = ['全国'].concat(res.data.map(p => p.name))
        }
      } catch (e) {}
    }
    // 确保当前定位省在选项里
    if (currentProvince && options.indexOf(currentProvince) === -1) {
      options = options.concat([currentProvince])
    }
    const idx = currentProvince ? Math.max(0, options.indexOf(currentProvince)) : 0
    this.setData({ provinceOptions: options, provinceIndex: idx })
  },

  // 退出搜索模式：回到浏览历史
  closeSearch() {
    this.setData({
      searchMode: false, searchKeyword: '', autoFocus: false,
      searchAssets: [], leftCol: [], rightCol: [],
      searchProvince: '', searchType: '', provinceIndex: 0, typeIndex: 0
    })
    this.loadHistory()
  },

  // 收藏视图返回「我的」页
  goBackProfile() {
    wx.switchTab({ url: '/pages/profile/profile' })
  },

  async loadSearchAssets(reset) {
    if (this.data.loading) return
    if (reset) this.setData({ page: 1, noMore: false, searchAssets: [] })
    this.setData({ loading: true })
    try {
      const loc = app.globalData.location
      let url = '/api/assets?page=' + this.data.page + '&limit=10&sort=' + this.data.sort
      url += '&search=' + encodeURIComponent(this.data.searchKeyword)
      // 对齐 PC 端：关键词+地区+类型可叠加
      if (this.data.searchProvince) url += '&province=' + encodeURIComponent(this.data.searchProvince)
      if (this.data.searchType) url += '&asset_type=' + encodeURIComponent(this.data.searchType)
      const res = await app.request({ url })
      if (res.success && res.data) {
        const newAssets = res.data.map(item => {
          let distanceText = ''
          if (item.gps_lat && item.gps_lng && loc.latitude) {
            const km = this.calcDistance(loc.latitude, loc.longitude, item.gps_lat, item.gps_lng)
            distanceText = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
          }
          return {
            ...item,
            title: item.title || '未命名资产',
            firstImage: app.getFirstImage(item.images),
            priceText: item.price_year ? '¥' + item.price_year + '万/年起' : '价格面议',
            badge: this.getBadge(item),
            distanceText
          }
        })
        const all = reset ? newAssets : this.data.searchAssets.concat(newAssets)
        const leftCol = [], rightCol = []
        all.forEach((item, i) => { if (i % 2 === 0) leftCol.push(item); else rightCol.push(item) })
        this.setData({ searchAssets: all, leftCol, rightCol, page: this.data.page + 1, noMore: newAssets.length < 10 })
      }
    } catch (e) {}
    finally { this.setData({ loading: false }); wx.stopPullDownRefresh() }
  },

  getTitle(type, source) {
    if (type) {
      const map = { '宅基地': '🏠 宅基地', '林地': '🌾 林地', '厂房': '🏭 厂房', '茶园': '🌿 茶园', '古宅': '🏡 古宅', '种植': '🌱 种植', '集体建设用地': '🏗️ 集体建设用地', '国有建设用地': '🏛️ 国有建设用地', '集体经营性建设用地': '🏭 经营性用地', '养殖用地': '🐟 养殖', '荒山': '⛰️ 荒山', '水域': '🌊 水域' }
      return map[type] || type
    }
    if (source) {
      const map = { 'official': '⚖️ 官方资产', 'village': '🏛️ 村委资产', 'ugc': '👤 个人资产' }
      return map[source] || '资产列表'
    }
    return '资产列表'
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 1 })
    }
    if (app.globalData._openFavorites) {
      app.globalData._openFavorites = false
      this.setData({ filterMode: false, searchMode: false, showFavorites: true, activeTab: 'fav' })
      this.loadFavorites()
      return
    }
    // 检查全局筛选参数（从金刚区跳转过来）
    const filterType = app.globalData._filterType
    const filterSource = app.globalData._filterSource
    if (filterType || filterSource) {
      const fallbackEnabled = app.globalData._filterFallback === true
      app.globalData._filterType = ''
      app.globalData._filterSource = ''
      app.globalData._filterFallback = false
      this.setData({
        filterMode: true,
        searchMode: false,
        showFavorites: false,
        filterType: filterType || '',
        filterSource: filterSource || '',
        filterAll: false,
        fallbackEnabled,
        fallbackApplied: false,
        fallbackNotice: '',
        filterTitle: this.getTitle(filterType, filterSource)
      })
      this.loadFilterAssets(true)
    } else if (app.globalData._showAll) {
      // 首页“查看全部”入口：显示全部资产（不按省份过滤）
      app.globalData._showAll = false
      this.setData({
        filterMode: true,
        searchMode: false,
        showFavorites: false,
        filterType: '',
        filterSource: '',
        filterAll: true,
        fallbackEnabled: false,
        fallbackApplied: false,
        fallbackNotice: '',
        filterTitle: '📋 全部资产'
      })
      this.loadFilterAssets(true)
    } else if (app.globalData._openSearchKeyword) {
      // 首页顶栏搜索框输入回车：带着关键词进入搜索模式并立即搜索
      const kw = app.globalData._openSearchKeyword
      app.globalData._openSearchKeyword = ''
      this.openSearch()
      this.setData({ searchKeyword: kw, autoFocus: false })
      this.loadSearchAssets(true)
    } else {
      // 点底部「看过」tab 默认进入：只显示浏览历史
      this.setData({ filterMode: false, searchMode: false, showFavorites: false })
      this.loadHistory()
    }
  },

  // ===== 筛选模式 =====
  async loadFilterAssets(reset) {
    if (this.data.loading) return
    if (reset) this.setData({ page: 1, noMore: false, filterAssets: [] })
    this.setData({ loading: true })
    let shouldFallback = false
    try {
      const loc = app.globalData.location
      let url = '/api/assets?page=' + this.data.page + '&limit=10&sort=' + this.data.sort
      if (this.data.filterType) url += '&asset_type=' + encodeURIComponent(this.data.filterType)
      if (this.data.filterSource) url += '&source=' + encodeURIComponent(this.data.filterSource)
      if (!this.data.filterAll && !this.data.fallbackApplied && loc.province) {
        url += '&province=' + encodeURIComponent(loc.province)
      }
      const res = await app.request({ url })
      if (res.success && res.data) {
        shouldFallback = reset && this.data.fallbackEnabled && !this.data.filterAll &&
          !this.data.fallbackApplied && !!loc.province && res.data.length === 0
        if (!shouldFallback) {
          const newAssets = res.data.map(item => {
            let distanceText = ''
            if (item.gps_lat && item.gps_lng && loc.latitude) {
              const km = this.calcDistance(loc.latitude, loc.longitude, item.gps_lat, item.gps_lng)
              distanceText = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
            }
            return {
              ...item,
              title: item.title || '未命名资产',
              firstImage: app.getFirstImage(item.images),
              priceText: item.price_year ? '¥' + item.price_year + '万/年起' : '价格面议',
              badge: this.getBadge(item),
              distanceText
            }
          })
          const all = reset ? newAssets : this.data.filterAssets.concat(newAssets)
          const leftCol = [], rightCol = []
          all.forEach((item, i) => { if (i % 2 === 0) leftCol.push(item); else rightCol.push(item) })
          this.setData({ filterAssets: all, leftCol, rightCol, page: this.data.page + 1, noMore: newAssets.length < 10 })
        }
      }
    } catch (e) {}
    finally { this.setData({ loading: false }); wx.stopPullDownRefresh() }

    if (shouldFallback) {
      const typeText = this.data.filterType || '资产'
      this.setData({
        fallbackApplied: true,
        fallbackNotice: '定位范围暂无' + typeText + '，已为你展示全国' + typeText
      })
      wx.showToast({ title: '已扩大至全国范围', icon: 'none' })
      return this.loadFilterAssets(true)
    }
  },

  changeSort(e) {
    this.setData({ sort: e.currentTarget.dataset.sort })
    if (this.data.searchMode) {
      this.loadSearchAssets(true)
    } else if (this.data.filterMode) {
      this.loadFilterAssets(true)
    }
  },

  // ===== 看过/收藏模式 =====
  switchTab(e) {
    this.setData({ activeTab: e.currentTarget.dataset.tab })
    this.loadData()
  },

  loadData() {
    this.setData({ loading: true })
    if (this.data.activeTab === 'history') this.loadHistory()
    else this.loadFavorites()
  },

  loadHistory() {
    const history = wx.getStorageSync('viewHistory') || []
    const list = history.map(item => ({
      ...item,
      firstImage: app.getFirstImage(item.images),
      priceText: item.price_year ? '¥' + item.price_year + '万/年起' : '价格面议',
      locationText: [item.city, item.district].filter(Boolean).join('·') || item.province || ''
    }))
    this.setData({ historyList: list, loading: false })
  },

  async loadFavorites() {
    try {
      const res = await app.request({ url: '/api/dashboard/favorites' })
      if (res.success && res.data) {
        const list = res.data.map(item => ({
          ...item,
          firstImage: app.getFirstImage(item.images),
          priceText: item.price_year ? '¥' + item.price_year + '万/年起' : '价格面议',
          locationText: item.asset_province || ''
        }))
        this.setData({ favList: list })
      } else {
        wx.showToast({ title: res.error || '收藏加载失败', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '网络异常，收藏加载失败', icon: 'none' })
    }
    finally { this.setData({ loading: false }) }
  },

  async removeFav(e) {
    const assetId = e.currentTarget.dataset.id
    try {
      const res = await app.request({ url: '/api/dashboard/favorites', method: 'POST', data: { assetId } })
      if (!res.success) { wx.showToast({ title: res.error || '操作失败', icon: 'none' }); return }
      this.setData({ favList: this.data.favList.filter(f => f.asset_id !== assetId) })
      wx.showToast({ title: '已取消收藏', icon: 'none' })
    } catch (e) {
      wx.showToast({ title: '网络异常，请重试', icon: 'none' })
    }
  },

  // ===== 通用 =====

  getBadge(item) {
    if (item.source_site) return '第三方'
    if (item.publisher_role === 'project_publisher') return '交易所'
    if (item.source_type === 'official') return '官方'
    if (item.source_type === 'village') return '村委'
    return '个人'
  },

  calcDistance(lat1, lng1, lat2, lng2) {
    const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLng = (lng2-lng1)*Math.PI/180
    const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLng/2)**2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))
  },

  goAsset(e) { wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id }) },
  goBack() {
    // 金刚区进入的列表页，返回首页
    wx.switchTab({ url: '/pages/index/index' })
  },
  onPullDownRefresh() {
    if (this.data.searchMode) this.loadSearchAssets(true)
    else if (this.data.filterMode) this.loadFilterAssets(true)
    else wx.stopPullDownRefresh()
  },
  onReachBottom() {
    if (this.data.searchMode && !this.data.noMore) this.loadSearchAssets(false)
    else if (this.data.filterMode && !this.data.noMore) this.loadFilterAssets(false)
  }
})
