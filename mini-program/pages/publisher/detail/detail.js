// pages/publisher/detail/detail.js — 发布者主页
const app = getApp()

const ROLE_LABELS = {
  user: '个人用户',
  broker: '认证合伙人',
  village_org: '村集体',
  data_editor: '数据录入员',
  project_publisher: '交易所/机构',
  notary: '公证处',
  lawyer: '律师',
  fengshui: '风水师',
  admin: '平台运营',
  superadmin: '超级管理员'
}

function resolveUrl(url) {
  if (!url) return ''
  if (url.startsWith('http')) return url
  return app.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
}

Page({
  data: {
    loading: true,
    error: '',
    publisher: {},
    roleLabel: '',
    specialtyList: [],
    assets: [],
    totalAssets: 0,
    bulkProjects: []
  },

  onLoad(options) {
    this.publisherId = parseInt(options.id)
    if (!this.publisherId) {
      this.setData({ loading: false, error: '无效的发布者ID' })
      return
    }
    this.loadPublisher()
  },

  async loadPublisher() {
    this.setData({ loading: true, error: '' })
    try {
      const res = await app.request({ url: '/api/publisher/' + this.publisherId })
      if (!res || !res.success || !res.data) {
        this.setData({ error: (res && res.error) || '发布者不存在' })
        return
      }

      const { publisher, assets, totalAssets, bulkProjects } = res.data
      let specialtyList = []
      try {
        if (publisher.broker_specialties) specialtyList = JSON.parse(publisher.broker_specialties)
      } catch (e) {}

      this.setData({
        publisher: {
          ...publisher,
          avatarUrl: resolveUrl(publisher.avatar_url),
          licenseUrl: resolveUrl(publisher.org_license),
          joinedAt: (publisher.created_at || '').slice(0, 10),
          introduction: publisher.bio || publisher.broker_bio || ''
        },
        roleLabel: ROLE_LABELS[publisher.role] || publisher.role,
        specialtyList,
        totalAssets: totalAssets || 0,
        assets: (assets || []).map(asset => ({
          ...asset,
          firstImage: app.getFirstImage(asset.images),
          priceText: app.formatAssetPrice(asset.price_year, asset.price_unit, asset.price_total),
          locationText: asset.location || [asset.province, asset.city].filter(Boolean).join(' · '),
          areaText: app.formatAssetArea(asset.area_mu, asset.area_unit),
          viewsText: (asset.views || 0) + ' 浏览'
        })),
        bulkProjects: (bulkProjects || []).map(project => ({
          ...project,
          priceText: project.price_start ? '¥' + project.price_start + '万/年起' : '价格面议',
          locationText: project.location || [project.province, project.city].filter(Boolean).join(' · '),
          areaText: project.area_sqm ? project.area_sqm + '㎡' : (project.area_mu ? project.area_mu + '亩' : '')
        }))
      })
    } catch (e) {
      this.setData({ error: e.message || '加载失败，请稍后重试' })
    } finally {
      this.setData({ loading: false })
    }
  },

  goAsset(e) {
    wx.navigateTo({ url: '/pages/asset/detail?id=' + e.currentTarget.dataset.id })
  },

  goBulk(e) {
    wx.navigateTo({ url: '/pages/bulk/detail/detail?id=' + e.currentTarget.dataset.id })
  },

  previewLicense() {
    const url = this.data.publisher.licenseUrl
    if (url) wx.previewImage({ urls: [url], current: url })
  },

  onShareAppMessage() {
    return {
      title: (this.data.publisher.nickname || '发布者') + '的主页',
      path: '/pages/publisher/detail/detail?id=' + this.publisherId
    }
  },

  onShareTimeline() {
    return {
      title: (this.data.publisher.nickname || '发布者') + '的主页',
      query: 'id=' + this.publisherId
    }
  }
})
