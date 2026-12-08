// pages/asset/publish.js — 发布资产页（完整版，对齐H5）
const app = getApp()

Page({
  data: {
    form: {
      title: '', description: '', province: '', city: '', district: '', address: '',
      area_mu: '', area_unit: 'm²', lease_years: '', price_year: '', price_unit: '万元/年', price_total: '',
      contact_name: '', contact_phone: '', asset_type: '',
      certification: 'uncertified'
    },
    typeOptions: app.assetConfig.ASSET_TYPES.map(t => t.value),
    typeIndex: -1,
    // 价格信息由资产类型决定（单位锁定，不让用户选），以下为初始默认，onLoad/选类型时刷新
    priceCfg: { priceUnit: '万元/年', areaUnit: 'm²', label: '年租金', placeholder: '每年（万元）', showAnnualPreview: false },
    annualPreview: '',

    // 流转方式
    transferOptions: [
      { key: 'lease', label: '租赁' },
      { key: 'transfer', label: '转让' },
      { key: 'grant', label: '出让' },
      { key: 'cooperation', label: '合作' },
      { key: 'equity', label: '入股' }
    ],
    transferIndex: 0,

    // 权证信息
    certOptions: [
      { key: 'uncertified', label: '❌ 未确权' },
      { key: 'pending', label: '⏳ 待确权' },
      { key: 'certified', label: '✅ 已确权' }
    ],
    certIndex: 0,
    ownerOptions: ['集体', '国有', '个人'],
    ownerIndex: -1,
    certTypeOptions: ['不动产权证书', '宅基地使用权证', '土地承包经营权证', '暂无'],
    certTypeIndex: -1,

    // 交通信息
    transportFields: [
      { key: 'highway', icon: '🚗', label: '距高速出口', options: ['15分钟内', '30分钟内', '60分钟内', '60分钟以上'], valueIndex: -1 },
      { key: 'rail', icon: '🚄', label: '距高铁站', options: ['15分钟内', '30分钟内', '60分钟内', '60分钟以上'], valueIndex: -1 },
      { key: 'airport', icon: '✈️', label: '距机场', options: ['30分钟内', '60分钟内', '90分钟内', '90分钟以上'], valueIndex: -1 },
      { key: 'bus', icon: '🚌', label: '公交', options: ['有直达', '需转车', '无公交'], valueIndex: -1 },
      { key: 'metro', icon: '🚇', label: '地铁', options: ['有站点', '规划中', '无地铁'], valueIndex: -1 }
    ],

    // 基建配套：每项三态（已通/未通/无法开通），statusIndex=-1 表示未填报
    infraStatusOptions: app.assetConfig.INFRA_STATUSES,
    infraItems: app.assetConfig.INFRA_ITEMS.map(i => ({ ...i, status: '', statusIndex: -1 })),

    // 环境指标
    envItems: [
      { key: 'comfort', icon: '🌡️', label: '舒适度', enabled: false },
      { key: 'air', icon: '🌬️', label: '空气质量', enabled: false },
      { key: 'water_quality', icon: '💧', label: '水质', enabled: false },
      { key: 'noise', icon: '🔇', label: '噪声指数', enabled: false }
    ],

    // 省市区三级联动（与 PC 端 AssetEditForm 一致，数据来自 /api/regions）
    provinceList: [],
    cityList: [],
    districtList: [],
    provinceIndex: 0,
    cityIndex: 0,
    districtIndex: 0,

    images: [],
    submitting: false
  },

  onLoad() {
    const user = app.globalData.user
    if (user) {
      this.setData({
        'form.contact_name': user.nickname || '',
        'form.contact_phone': user.phone || ''
      })
    }
    const loc = app.globalData.location
    if (loc.province) {
      this.applyRegionAddress(loc)
    } else {
      this.fetchRegionNames('province').then((provinces) => this.setData({ provinceList: provinces }))
    }
    // 初始化价格填法（按当前/默认资产类型锁定单位）
    this._applyPriceConfig(this.data.form.asset_type)
  },

  onInput(e) {
    const field = e.currentTarget.dataset.field
    const val = e.detail.value
    this.setData({ ['form.' + field]: val })
    // 面积或单价变化时，实时重算年租金预览
    if (field === 'area_mu' || field === 'price_year') {
      const f = Object.assign({}, this.data.form, { [field]: val })
      const show = this.data.priceCfg && this.data.priceCfg.showAnnualPreview
      const r = show ? app.computeAnnualRent(f.price_year, f.price_unit, f.area_mu) : null
      this.setData({ annualPreview: r ? r.text : '' })
    }
  },

  // 按资产类型刷新价格填法 + 单位 + 年租金预览
  _applyPriceConfig(type) {
    const c = app.getPriceConfig(type)
    this.setData({
      priceCfg: c,
      'form.area_unit': c.areaUnit,
      'form.price_unit': c.priceUnit
    })
    this._refreshAnnual()
  },

  _refreshAnnual() {
    const c = this.data.priceCfg
    if (!c || !c.showAnnualPreview) { this.setData({ annualPreview: '' }); return }
    const r = app.computeAnnualRent(this.data.form.price_year, this.data.form.price_unit, this.data.form.area_mu)
    this.setData({ annualPreview: r ? r.text : '' })
  },

  onTypeChange(e) {
    const idx = Number(e.detail.value)
    const type = this.data.typeOptions[idx]
    this.setData({ typeIndex: idx, 'form.asset_type': type })
    this._applyPriceConfig(type)
  },

  onTransferChange(e) {
    this.setData({ transferIndex: e.detail.value })
  },

  onCertChange(e) {
    const idx = e.detail.value
    this.setData({ certIndex: idx, 'form.certification': this.data.certOptions[idx].key })
  },

  onOwnerChange(e) {
    this.setData({ ownerIndex: e.detail.value })
  },

  onCertTypeChange(e) {
    this.setData({ certTypeIndex: e.detail.value })
  },

  onTransportChange(e) {
    const key = e.currentTarget.dataset.key
    const idx = e.detail.value
    const fields = this.data.transportFields.map(f =>
      f.key === key ? { ...f, valueIndex: idx } : f
    )
    this.setData({ transportFields: fields })
  },

  onInfraStatusChange(e) {
    const idx = Number(e.currentTarget.dataset.index)
    const val = Number(e.detail.value)
    const items = this.data.infraItems.slice()
    items[idx] = { ...items[idx], statusIndex: val, status: this.data.infraStatusOptions[val] }
    this.setData({ infraItems: items })
  },

  toggleEnv(e) {
    const idx = e.currentTarget.dataset.index
    const items = this.data.envItems.slice()
    items[idx].enabled = !items[idx].enabled
    this.setData({ envItems: items })
  },

  getGPS() {
    wx.getLocation({
      type: 'gcj02',
      success: (res) => {
        this._gpsLat = res.latitude
        this._gpsLng = res.longitude
        // 通过后端代理反查地址（腾讯地图 Key 配置在服务端，不暴露到前端）
        wx.request({
          url: app.globalData.baseUrl + '/api/wx/geocoder?lat=' + res.latitude + '&lng=' + res.longitude,
          success: (addrRes) => {
            const data = addrRes.data || {}
            const addr = data.address || {}
            if (data.success && (addr.province || addr.city)) {
              this.applyRegionAddress(addr).then(() => {
                this.fillAddressDetail(addr)
                if (addr.district) {
                  wx.showToast({ title: '定位成功', icon: 'success' })
                } else {
                  wx.showToast({ title: '已定位，请选择区县', icon: 'none' })
                }
              })
            } else {
              wx.showToast({ title: '定位失败，请手动选择省市区', icon: 'none' })
            }
          },
          fail: () => wx.showToast({ title: '地址解析失败，请手动选择省市区', icon: 'none' })
        })
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('auth') > -1) {
          wx.showModal({
            title: '需要定位权限',
            content: '请在设置中允许小程序获取位置信息',
            confirmText: '去设置',
            success: (r) => { if (r.confirm) wx.openSetting() }
          })
        } else {
          wx.showToast({ title: '定位失败，请检查定位权限', icon: 'none' })
        }
      }
    })
  },

  // 详细地址：去掉已填的省市区前缀，只保留街道/村
  fillAddressDetail(addr) {
    let detail = addr.detail || ''
    ;[addr.province, addr.city, addr.district].forEach((p) => {
      if (p) detail = detail.replace(p, '')
    })
    detail = detail.trim()
    if (detail) this.setData({ 'form.address': detail })
  },

  // 请求行政区列表
  fetchRegionNames(level, province, city) {
    return new Promise((resolve) => {
      let url = app.globalData.baseUrl + '/api/regions?level=' + level
      if (province) url += '&province=' + encodeURIComponent(province)
      if (city) url += '&city=' + encodeURIComponent(city)
      wx.request({
        url,
        success: (res) => {
          const list = (res.data && res.data.data) || []
          resolve(list.map((r) => r.name))
        },
        fail: () => resolve([])
      })
    })
  },

  // 把定位/已有数据同步到省市区三级选择器
  applyRegionAddress(addr) {
    return this.fetchRegionNames('province').then((provinces) => {
      const patch = {
        provinceList: provinces,
        provinceIndex: Math.max(0, provinces.indexOf(addr.province)),
        'form.province': addr.province || ''
      }
      if (!addr.province) {
        this.setData(patch)
        return
      }
      return this.fetchRegionNames('city', addr.province).then((cities) => {
        patch.cityList = cities
        patch.cityIndex = Math.max(0, cities.indexOf(addr.city))
        patch['form.city'] = addr.city || ''
        if (!addr.city) {
          this.setData(patch)
          return
        }
        return this.fetchRegionNames('district', addr.province, addr.city).then((districts) => {
          patch.districtList = districts
          patch.districtIndex = Math.max(0, districts.indexOf(addr.district))
          patch['form.district'] = addr.district || ''
          this.setData(patch)
        })
      })
    })
  },

  onProvinceChange(e) {
    const idx = Number(e.detail.value)
    const province = this.data.provinceList[idx] || ''
    this.setData({
      provinceIndex: idx,
      cityIndex: 0,
      districtIndex: 0,
      cityList: [],
      districtList: [],
      'form.province': province,
      'form.city': '',
      'form.district': ''
    })
    if (province) {
      this.fetchRegionNames('city', province).then((cities) => this.setData({ cityList: cities }))
    }
  },

  onCityChange(e) {
    const idx = Number(e.detail.value)
    const city = this.data.cityList[idx] || ''
    this.setData({
      cityIndex: idx,
      districtIndex: 0,
      districtList: [],
      'form.city': city,
      'form.district': ''
    })
    if (city) {
      this.fetchRegionNames('district', this.data.form.province, city)
        .then((districts) => this.setData({ districtList: districts }))
    }
  },

  onDistrictChange(e) {
    const idx = Number(e.detail.value)
    const district = this.data.districtList[idx] || ''
    this.setData({ districtIndex: idx, 'form.district': district })
  },

  chooseImage() {
    wx.chooseMedia({
      count: 9 - this.data.images.length,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        this.setData({ images: this.data.images.concat(res.tempFiles.map(f => f.tempFilePath)) })
      }
    })
  },

  removeImage(e) {
    const images = this.data.images.slice()
    images.splice(e.currentTarget.dataset.index, 1)
    this.setData({ images })
  },

  async submitForm() {
    const { form, images, transportFields, infraItems, envItems, certOptions, ownerOptions, certTypeOptions } = this.data
    if (!form.title) { wx.showToast({ title: '请填写标题', icon: 'none' }); return }
    if (!form.province) { wx.showToast({ title: '请填写省份', icon: 'none' }); return }
    if (this.data.typeIndex < 0) { wx.showToast({ title: '请选择资产类型', icon: 'none' }); return }

    this.setData({ submitting: true })

    try {
      // 上传图片
      let imageUrls = []
      for (const img of images) {
        try { const url = await this.uploadImage(img); if (url) imageUrls.push(url) } catch (e) {}
      }

      // 组装交通信息
      const transport = {}
      transportFields.forEach(f => {
        if (f.valueIndex >= 0) transport[f.key] = f.options[f.valueIndex]
      })

      // 组装基建/环境信息（带 icon，与 H5 AssetEditForm 格式对齐）
      const infra = infraItems.filter(i => i.status).map(i => ({ key: i.key, icon: i.icon, label: i.label, status: i.status }))
      const env = envItems.filter(i => i.enabled).map(i => ({ key: i.key, icon: i.icon, label: i.label, value: '达标' }))

      // 组装权证信息
      const certInfo = {}
      if (this.data.ownerIndex >= 0) certInfo.ownership_type = ownerOptions[this.data.ownerIndex]
      if (this.data.certTypeIndex >= 0) certInfo.cert_type = certTypeOptions[this.data.certTypeIndex]

      const data = {
        ...form,
        target: 'asset',
        transfer_type: this.data.transferOptions[this.data.transferIndex]?.key || 'lease',
        area_mu: form.area_mu ? parseFloat(form.area_mu) : null,
        lease_years: form.lease_years ? parseInt(form.lease_years) : null,
        price_year: form.price_year ? parseFloat(form.price_year) : null,
        price_total: form.price_total ? parseFloat(form.price_total) : null,
        images: imageUrls,
        gps_lat: this._gpsLat || null,
        gps_lng: this._gpsLng || null,
        transport_info: Object.keys(transport).length > 0 ? transport : undefined,
        infra_details: (infra.length > 0 || env.length > 0) ? JSON.stringify({ infra, env }) : undefined,
        cert_info: Object.keys(certInfo).length > 0 ? certInfo : undefined
      }

      const res = await app.request({ url: '/api/dashboard/publish', method: 'POST', data })
      if (res.success) {
        wx.showModal({
          title: '提交成功', content: '您的资产已提交审核，审核通过后将自动上架。',
          showCancel: false, success: () => wx.navigateBack()
        })
      } else {
        wx.showToast({ title: res.error || '提交失败，请检查必填项', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '提交失败', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  // 上传前压缩：降低图片体积，加快首页/详情页加载（失败则用原图）
  compressImage(filePath) {
    return new Promise((resolve) => {
      wx.compressImage({
        src: filePath,
        quality: 72,
        success: (res) => resolve(res.tempFilePath || filePath),
        fail: () => resolve(filePath)
      })
    })
  },

  // 图片上传：两步走（与 H5 AssetEditForm 同流程）
  // 1) POST /api/upload/r2 换取带 key 的 uploadUrl（服务端生成 key 并拼进 uploadUrl）
  // 2) wx.uploadFile 直传 R2
  // 修复 Bug：此前直传 /api/upload/r2/direct 没带 key 查询参数，服务端返回 400「缺少 key」
  async uploadImage(originalPath) {
    const filePath = await this.compressImage(originalPath)
    return new Promise((resolve, reject) => {
      // 根据临时文件推断扩展名和 MIME 类型
      const rawName = filePath.split('/').pop() || 'image.jpg'
      let ext = rawName.includes('.') ? rawName.split('.').pop().toLowerCase() : 'jpg'
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].indexOf(ext) < 0) ext = 'jpg'
      const contentType = 'image/' + (ext === 'jpg' ? 'jpeg' : ext)

      // 第一步：换取上传凭证（服务端生成 key 并返回 uploadUrl）
      wx.request({
        url: app.globalData.baseUrl + '/api/upload/r2',
        method: 'POST',
        header: { 'Content-Type': 'application/json', 'Authorization': 'Bearer ' + app.globalData.token },
        data: { filename: 'mini-' + Date.now() + '.' + ext, contentType: contentType },
        success: (presignRes) => {
          const presign = presignRes.data || {}
          if (!presign.success || !presign.uploadUrl) {
            reject(new Error(presign.error || '获取上传凭证失败'))
            return
          }
          // 第二步：直传 R2（uploadUrl 自带服务端分配的 key）
          wx.uploadFile({
            url: app.globalData.baseUrl + presign.uploadUrl,
            filePath, name: 'file',
            header: { 'Authorization': 'Bearer ' + app.globalData.token },
            success: (res) => {
              try {
                const data = JSON.parse(res.data)
                data.success && data.url ? resolve(data.url) : reject(new Error(data.error || '上传失败'))
              } catch (e) { reject(e) }
            },
            fail: reject
          })
        },
        fail: reject
      })
    })
  }
})
