// app.js — 小程序入口
App({
  globalData: {
    baseUrl: 'https://z.zjd.cn',
    token: '',
    user: null,
    location: { latitude: 0, longitude: 0, province: '', city: '', district: '' }
  },

  // ═══ 资产统一配置（与 Web lib/asset-config.ts 保持一致） ═══
  // priceMode 决定发布时价格怎么填：annual=年租金(万元/年)；perMu=单价(元/亩/年)自动算年租金；perSqm=单价(元/m²/年)
  assetConfig: {
    ASSET_TYPES: [
      { value: '耕地', icon: '🌾', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '林地', icon: '🌲', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '果园', icon: '🍊', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '荒山', icon: '⛰️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '养殖用地', icon: '🐟', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '水域', icon: '🌊', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '林盘', icon: '🌿', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '集体建设用地', icon: '🏗️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '国有建设用地', icon: '🏛️', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '农房', icon: '🏘️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
      { value: '古村落', icon: '🏚️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
      { value: '民宿群', icon: '🏡', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
      { value: '厂房', icon: '🏭', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
      { value: '商铺', icon: '🏪', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
      { value: '商业', icon: '🏬', category: 'building', areaUnit: 'm²', priceMode: 'perSqm' },
      // 数据库存量实际存在、曾遗漏的类型（与 Web lib/asset-config.ts、asset_types 表三处对齐）
      { value: '茶园', icon: '🍵', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '宅基地', icon: '🏠', category: 'land', areaUnit: '亩', priceMode: 'perMu' },
      { value: '古宅群', icon: '🏚️', category: 'building', areaUnit: 'm²', priceMode: 'annual' },
      { value: '其他', icon: '🏞️', category: 'land', areaUnit: '亩', priceMode: 'perMu' }
    ],
    AREA_UNITS: ['亩', 'm²'],
    PRICE_UNITS: ['万元/年', '元/亩/年', '元/m²/年', '元/年'],
    INFRA_ITEMS: [
      { key: 'water_tap', icon: '🚰', label: '自来水' },
      { key: 'water_well', icon: '💧', label: '井水' },
      { key: 'water_spring', icon: '⛲', label: '山泉水' },
      { key: 'power_residential', icon: '💡', label: '民用电' },
      { key: 'power_three_phase', icon: '⚡', label: '三相电' },
      { key: 'gas', icon: '🔥', label: '天然气' },
      { key: 'network', icon: '📶', label: '网络' },
      { key: 'road', icon: '🛣️', label: '道路' },
      { key: 'sewage', icon: '🚽', label: '排污' }
    ],
    INFRA_STATUSES: ['已通', '未通', '无法开通'],
    LEGACY_INFRA_KEY_MAP: { electricity: 'power_residential', water: 'water_tap' }
  },

  // 按资产类型决定价格信息怎么填（单位锁定，不让用户选）
  getPriceConfig(assetType) {
    const def = this.assetConfig.ASSET_TYPES.find(t => t.value === assetType)
    switch (def && def.priceMode) {
      case 'perMu':
        return { priceUnit: '元/亩/年', areaUnit: '亩', priceMode: 'perMu', label: '单价', placeholder: '每亩每年（元）', step: '0.01', showAnnualPreview: true, previewHint: '年租金 = 单价 × 面积' }
      case 'perSqm':
        return { priceUnit: '元/m²/年', areaUnit: 'm²', priceMode: 'perSqm', label: '单价', placeholder: '每平米每年（元）', step: '0.01', showAnnualPreview: true, previewHint: '年租金 = 单价 × 面积' }
      case 'annual':
      default:
        return { priceUnit: '万元/年', areaUnit: 'm²', priceMode: 'annual', label: '年租金', placeholder: '每年（万元）', step: '0.1', showAnnualPreview: false }
    }
  },

  // 兼容旧调用：默认单位委托给 getPriceConfig
  getDefaultUnits(assetType) {
    const c = this.getPriceConfig(assetType)
    return { area_unit: c.areaUnit, price_unit: c.priceUnit }
  },

  // 由单价 + 面积反推年租金（万元/年），用于发布页预览
  computeAnnualRent(priceYear, priceUnit, area) {
    const py = parseFloat(String(priceYear == null ? '' : priceYear))
    if (!isFinite(py) || py <= 0) return null
    let wan
    if (priceUnit === '元/亩/年' || priceUnit === '元/m²/年') {
      const ar = parseFloat(String(area == null ? '' : area))
      if (!isFinite(ar) || ar <= 0) return null
      wan = (py * ar) / 10000
    } else if (priceUnit === '元/年') {
      wan = py / 10000
    } else {
      wan = py
    }
    const digits = wan >= 100 ? 0 : (wan >= 1 ? 1 : 2)
    return { wan: wan, text: wan.toFixed(digits) + ' 万元/年' }
  },

  formatAssetArea(area, unit) {
    if (area === null || area === undefined || area === '') return '';
    return area + ' ' + (unit || '亩');
  },

  formatAssetPrice(priceYear, unit, priceTotal) {
    if (priceYear !== null && priceYear !== undefined && priceYear !== '') {
      return priceYear + ' ' + (unit || '万元/年');
    }
    if (priceTotal !== null && priceTotal !== undefined && priceTotal !== '') {
      return priceTotal + ' 万';
    }
    return '价格面议';
  },

  onLaunch() {
    // 恢复登录状态
    const token = wx.getStorageSync('token')
    const user = wx.getStorageSync('user')
    if (token) this.globalData.token = token
    if (user) this.globalData.user = user
    // 恢复上次定位：先让首页用缓存地区立即出数据，GPS 出来后再校正
    const cachedLoc = wx.getStorageSync('location_cache')
    if (cachedLoc && cachedLoc.province) {
      this.globalData.location = { ...this.globalData.location, ...cachedLoc }
    }
    // 自动定位
    this.locate()
  },

  // GPS 定位（用户拒绝则展示全国数据，不再用 IP 兜底）
  locate() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this.globalData.location.latitude = res.latitude
        this.globalData.location.longitude = res.longitude
        // 反查地址（通过后端代理，避免暴露 API Key）
        this.reverseGeocode(res.latitude, res.longitude)
      },
      fail: (err) => {
        console.warn('GPS 定位失败或用户拒绝，展示全国数据:', err.errMsg)
        // 用户拒绝/系统失败：保持 province=''，通知页面加载全国数据
        this.notifyLocation()
      }
    })
  },

  // 通过后端 API 反向地理编码（安全，不暴露 Key）
  reverseGeocode(lat, lng) {
    wx.request({
      url: this.globalData.baseUrl + '/api/wx/geocoder?lat=' + lat + '&lng=' + lng,
      success: (res) => {
        if (res.data && res.data.success && res.data.address) {
          const addr = res.data.address
          this.globalData.location.province = addr.province || ''
          this.globalData.location.city = addr.city || ''
          this.globalData.location.district = addr.district || ''
          this.saveLocationCache()
          console.log('定位成功:', addr.province, addr.city)
        } else {
          console.warn('反向地理编码失败，展示全国数据')
        }
        this.notifyLocation()
      },
      fail: () => {
        console.warn('反向地理编码请求失败，展示全国数据')
        this.notifyLocation()
      }
    })
  },
    // 定位就绪后通知当前页面刷新
  notifyLocation() {
    this.globalData.locationDone = true
    if (typeof this.locationReadyCallback === 'function') {
      this.locationReadyCallback(this.globalData.location)
    }
  },

  // 持久化定位结果：下次启动先用缓存地区加载，避免等 GPS
  saveLocationCache() {
    const loc = this.globalData.location
    if (!loc.province) return
    try {
      wx.setStorageSync('location_cache', {
        latitude: loc.latitude,
        longitude: loc.longitude,
        province: loc.province,
        city: loc.city,
        district: loc.district
      })
    } catch (e) {}
  },

  // 获取图片URL（R2代理处理）
  getFirstImage(imagesJson) {
    if (!imagesJson) return '/static/logo.png'
    try {
      const arr = JSON.parse(imagesJson)
      if (Array.isArray(arr) && arr.length > 0) {
        const first = arr[0]
        let url = (typeof first === 'object' ? (first.thumb || first.url) : first) || ''
        if (!url) return '/static/logo.png'
        if (url.startsWith('/api/images/') || url.startsWith('api/images/')) {
          return this.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
        }
        if (url.startsWith('http')) return url
        return this.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
      }
    } catch (e) {}
    return '/static/logo.png'
  },

  // 相对图片路径转完整URL（小程序 image 不支持相对路径，PC 端相对路径由浏览器自动补全）
  fullUrl(url) {
    if (!url || typeof url !== 'string') return ''
    if (url.startsWith('http://') || url.startsWith('https://')) return url
    return this.globalData.baseUrl + (url.startsWith('/') ? '' : '/') + url
  },

  // 统一请求
  request(options) {
    return new Promise((resolve, reject) => {
      const header = { 'Content-Type': 'application/json' }
      if (this.globalData.token) {
        header['Authorization'] = 'Bearer ' + this.globalData.token
      }
      wx.request({
        url: this.globalData.baseUrl + options.url,
        method: options.method || 'GET',
        data: options.data,
        header,
        timeout: 15000,
        success: (res) => {
          if (res.statusCode === 401) {
            // 只清除 token，不强制跳转（避免登录后立即被踢回）
            this.globalData.token = ''
            this.globalData.user = null
            wx.removeStorageSync('token')
            wx.removeStorageSync('user')
            reject(new Error('请先登录'))
            return
          }
          resolve(res.data)
        },
        fail: reject
      })
    })
  }
})
