// pages/bulk/list/list.js — 大宗路演列表
const app = getApp()

Page({
  data: {
    items: [],
    leftCol: [],
    rightCol: [],
    loading: false,
    page: 1,
    noMore: false,
    provinceFallback: false
  },

  onLoad() { this.loadItems(true) },

  async loadItems(reset) {
    if (this.data.loading) return
    if (reset) {
      this.useAll = false
      this.setData({ page: 1, noMore: false, items: [], provinceFallback: false })
    }
    this.setData({ loading: true })
    try {
      // 定位可能还没返回，不能直接读 loc.province，否则会抛错导致整页空白
      const loc = app.globalData.location || {}
      const baseUrl = '/api/bulk-projects?page=' + this.data.page + '&limit=10'
      const useProvince = !!loc.province && !this.useAll
      let url = baseUrl + (useProvince ? '&province=' + encodeURIComponent(loc.province) : '')
      let res = await app.request({ url })
      let fallback = false
      // 当前省份没有大宗项目时自动回退到全国，避免从金刚区点进来是空的
      if (reset && useProvince && res.success && Array.isArray(res.data) && res.data.length === 0) {
        this.useAll = true
        fallback = true
        res = await app.request({ url: baseUrl })
      }
      if (res.success && res.data) {
        const newItems = res.data.map(item => ({
          ...item,
          firstImage: app.getFirstImage(item.images),
          code: item.code || 'ZJD-' + String(item.id).padStart(3, '0'),
          priceText: item.price_start ? '¥' + item.price_start + '万/年起' : '价格面议',
          areaText: item.area_sqm ? '约' + item.area_sqm + '㎡' : (item.area_mu ? '约' + Math.round(item.area_mu * 666.7) + '㎡' : ''),
          yieldText: item.yield_rate ? item.yield_rate + '%收益率' : ''
        }))
        const all = reset ? newItems : this.data.items.concat(newItems)
        const leftCol = [], rightCol = []
        all.forEach((item, i) => { if (i % 2 === 0) leftCol.push(item); else rightCol.push(item) })
        this.setData({ items: all, leftCol, rightCol, page: this.data.page + 1, noMore: newItems.length < 10, provinceFallback: fallback })
      }
    } catch (e) {}
    finally { this.setData({ loading: false }); wx.stopPullDownRefresh() }
  },

  goDetail(e) { wx.navigateTo({ url: '/pages/bulk/detail/detail?id=' + e.currentTarget.dataset.id }) },
  onPullDownRefresh() { this.loadItems(true) },
  onReachBottom() { if (!this.data.noMore) this.loadItems(false) },

  onShareAppMessage() {
    return { title: '大宗路演项目 · 宅基点', path: '/pages/bulk/list/list' }
  },

  onShareTimeline() {
    return { title: '大宗路演项目 · 宅基点' }
  }
})
