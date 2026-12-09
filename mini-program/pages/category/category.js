// pages/category/category.js — 资产栏目专题页（所有类型共用，通过 type 参数切换数据）
const app = getApp()

// 页面参数需要解码一次：未解码时中文类型会变成 %E5%86%9C%E6%88%BF 导致接口查不到数据
function safeDecode(value) {
  if (!value) return ''
  try { return decodeURIComponent(value) } catch (e) { return value }
}

// 农房栏目同时包含历史遗留的宅基地资产
const TYPE_EXTRA = { '农房': ['宅基地'] }

Page({
  data: {
    assetType: '',
    title: '全部资产',
    subtitle: '汇集各类农村闲置资源',
    icon: '🏘️',
    assets: [],
    leftCol: [],
    rightCol: [],
    sort: 'views',
    page: 1,
    noMore: false,
    loading: false,
    loadError: false
  },

  onLoad(options) {
    const assetType = safeDecode(options.type).trim()
    const config = app.assetConfig.ASSET_TYPES.find(item => item.value === assetType)
    const title = config ? config.value + '专题' : '全部资产'
    this.setData({
      assetType,
      title,
      subtitle: config ? '优选' + config.value + '资源，发现乡村新价值' : '汇集各类农村闲置资源',
      icon: config ? config.icon : '🏘️'
    })
    wx.setNavigationBarTitle({ title: config ? config.value + '资产' : '全部资产' })
    this.loadAssets(true)
  },

  async loadAssets(reset) {
    if (this.data.loading) return
    if (reset) this.setData({ page: 1, noMore: false, assets: [], leftCol: [], rightCol: [] })
    this.setData({ loading: true, loadError: false })
    try {
      const loc = app.globalData.location || {}
      let url = '/api/assets?page=' + this.data.page + '&limit=10&sort=' + this.data.sort
      if (this.data.assetType) {
        const types = [this.data.assetType].concat(TYPE_EXTRA[this.data.assetType] || [])
        url += '&asset_type=' + encodeURIComponent(types.join(','))
        // 定位范围内的资源优先展示，全国资源排在后面（不过滤）
        if (loc.province) url += '&prior_province=' + encodeURIComponent(loc.province)
      }
      const res = await app.request({ url })
      if (!res.success || !Array.isArray(res.data)) throw new Error(res.error || '资产加载失败')

      const newAssets = this.formatAssets(res.data)
      const allAssets = reset ? newAssets : this.data.assets.concat(newAssets)
      const leftCol = []
      const rightCol = []
      allAssets.forEach((item, index) => {
        if (index % 2 === 0) leftCol.push(item)
        else rightCol.push(item)
      })
      this.setData({
        assets: allAssets,
        leftCol,
        rightCol,
        page: this.data.page + 1,
        noMore: newAssets.length < 10
      })
    } catch (e) {
      this.setData({ loadError: true })
    } finally {
      this.setData({ loading: false })
      wx.stopPullDownRefresh()
    }
  },

  formatAssets(items) {
    const loc = app.globalData.location || {}
    return items.map(item => {
      let distanceText = ''
      if (item.gps_lat && item.gps_lng && loc.latitude) {
        const km = this.calcDistance(loc.latitude, loc.longitude, item.gps_lat, item.gps_lng)
        distanceText = km < 1 ? Math.round(km * 1000) + 'm' : km.toFixed(1) + 'km'
      }
      const views = item.views || 0
      return {
        ...item,
        title: item.title || '未命名资产',
        descText: item.description ? item.description.replace(/<[^>]*>/g, '').substring(0, 30) : '',
        firstImage: app.getFirstImage(item.images),
        priceText: app.formatAssetPrice(item.price_year, item.price_unit, item.price_total),
        badge: this.getBadge(item),
        distanceText,
        viewsText: views >= 10000 ? (views / 10000).toFixed(1) + 'w' : views >= 1000 ? (views / 1000).toFixed(1) + 'k' : views > 0 ? views + '' : ''
      }
    })
  },

  getBadge(item) {
    if (item.source_site) return '第三方'
    if (item.publisher_role === 'project_publisher') return '交易所'
    if (item.source_type === 'official') return '官方'
    if (item.source_type === 'village') return '村委'
    return '个人'
  },

  calcDistance(lat1, lng1, lat2, lng2) {
    const R = 6371
    const dLat = (lat2 - lat1) * Math.PI / 180
    const dLng = (lng2 - lng1) * Math.PI / 180
    const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLng / 2) ** 2
    return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  },

  changeSort(e) {
    if (this.data.loading) return
    this.setData({ sort: e.currentTarget.dataset.sort })
    this.loadAssets(true)
  },

  goAsset(e) {
    wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id })
  },

  retryLoad() {
    this.loadAssets(true)
  },

  onPullDownRefresh() {
    this.loadAssets(true)
  },

  onReachBottom() {
    if (!this.data.noMore) this.loadAssets(false)
  },

  getShareInfo() {
    const first = this.data.assets[0] || {}
    return {
      title: this.data.title + ' · 宅基点',
      query: this.data.assetType ? 'type=' + encodeURIComponent(this.data.assetType) : '',
      imageUrl: first.firstImage || ''
    }
  },

  onShareAppMessage() {
    const share = this.getShareInfo()
    return {
      title: share.title,
      path: '/pages/category/category' + (share.query ? '?' + share.query : ''),
      imageUrl: share.imageUrl
    }
  },

  onShareTimeline() {
    const share = this.getShareInfo()
    return { title: share.title, query: share.query, imageUrl: share.imageUrl }
  }
})
