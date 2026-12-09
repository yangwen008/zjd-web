// pages/search/search.js — 「看过」浏览历史 + 从「我的」进入的收藏视图
const app = getApp()

Page({
  data: {
    showFavorites: false,
    historyList: [],
    favList: [],
    loading: false
  },

  onShow() {
    if (typeof this.getTabBar === 'function' && this.getTabBar()) {
      this.getTabBar().setData({ current: 1 })
    }
    if (app.globalData._openFavorites) {
      app.globalData._openFavorites = false
      this.setData({ showFavorites: true })
      this.loadFavorites()
      return
    }
    // 底部「看过」tab 永远只展示浏览历史，不再承接搜索和栏目筛选
    this.setData({ showFavorites: false })
    this.loadHistory()
  },

  openSearch() {
    wx.navigateTo({ url: '/pages/search-result/search-result' })
  },

  goBackProfile() {
    wx.switchTab({ url: '/pages/profile/profile' })
  },

  loadHistory() {
    const history = wx.getStorageSync('viewHistory') || []
    const list = history.map(item => ({
      ...item,
      firstImage: app.getFirstImage(item.images),
      priceText: app.formatAssetPrice(item.price_year, item.price_unit, item.price_total),
      locationText: [item.city, item.district].filter(Boolean).join('·') || item.province || ''
    }))
    this.setData({ historyList: list, loading: false })
  },

  async loadFavorites() {
    this.setData({ loading: true })
    try {
      const res = await app.request({ url: '/api/dashboard/favorites' })
      if (res.success && res.data) {
        const list = res.data.map(item => ({
          ...item,
          firstImage: app.getFirstImage(item.images),
          priceText: app.formatAssetPrice(item.price_year, item.price_unit, item.price_total),
          locationText: item.asset_province || ''
        }))
        this.setData({ favList: list })
      } else {
        wx.showToast({ title: res.error || '收藏加载失败', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '网络异常，收藏加载失败', icon: 'none' })
    } finally {
      this.setData({ loading: false })
    }
  },

  async removeFav(e) {
    const assetId = e.currentTarget.dataset.id
    try {
      const res = await app.request({ url: '/api/dashboard/favorites', method: 'POST', data: { assetId } })
      if (!res.success) {
        wx.showToast({ title: res.error || '操作失败', icon: 'none' })
        return
      }
      this.setData({ favList: this.data.favList.filter(item => item.asset_id !== assetId) })
      wx.showToast({ title: '已取消收藏', icon: 'none' })
    } catch (e) {
      wx.showToast({ title: '网络异常，请重试', icon: 'none' })
    }
  },

  goAsset(e) {
    wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id })
  }
})
