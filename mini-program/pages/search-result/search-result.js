// pages/search-result/search-result.js — 独立资产搜索结果页
const app = getApp()

// 页面参数需要解码一次：未解码时中文关键词会变成 %E9%83%BD... 导致搜索匹配不到
function safeDecode(value) {
  if (!value) return ''
  try { return decodeURIComponent(value) } catch (e) { return value }
}

Page({
  data: {
    keyword: '',
    inputValue: '',
    autoFocus: true,
    searched: false,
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
    const keyword = safeDecode(options.q).trim()
    if (keyword) {
      this.setData({ keyword, inputValue: keyword, autoFocus: false, searched: true })
      this.loadAssets(true)
    }
  },

  onSearchInput(e) {
    this.setData({ inputValue: e.detail.value })
  },

  doSearch() {
    if (this.data.loading) return
    const keyword = this.data.inputValue.trim()
    if (!keyword) {
      wx.showToast({ title: '请输入搜索关键词', icon: 'none' })
      return
    }
    this.setData({ keyword, autoFocus: false, searched: true })
    this.loadAssets(true)
  },

  clearSearch() {
    if (this.data.loading) return
    this.setData({
      keyword: '',
      inputValue: '',
      autoFocus: true,
      searched: false,
      assets: [],
      leftCol: [],
      rightCol: [],
      page: 1,
      noMore: false,
      loadError: false
    })
  },

  async loadAssets(reset) {
    if (this.data.loading || !this.data.keyword) return
    if (reset) this.setData({ page: 1, noMore: false, assets: [], leftCol: [], rightCol: [] })
    this.setData({ loading: true, loadError: false })
    try {
      let url = '/api/assets?page=' + this.data.page + '&limit=10&sort=' + this.data.sort
      url += '&search=' + encodeURIComponent(this.data.keyword)
      // 全局关键词搜索，不叠加定位或栏目筛选
      const res = await app.request({ url })
      if (!res.success || !Array.isArray(res.data)) throw new Error(res.error || '搜索失败')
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
    if (this.data.keyword) this.loadAssets(true)
    else wx.stopPullDownRefresh()
  },

  onReachBottom() {
    if (this.data.keyword && !this.data.noMore) this.loadAssets(false)
  }
})
