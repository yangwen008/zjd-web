// pages/asset/publish.js — 发布资产页（完整版，对齐H5）
const app = getApp()

Page({
  data: {
    form: {
      title: '', description: '', province: '', city: '', district: '', address: '',
      area_mu: '', lease_years: '', price_year: '', price_total: '',
      contact_name: '', contact_phone: '', asset_type: '',
      certification: 'uncertified'
    },
    typeOptions: ['林地', '茶园', '古宅', '种植', '集体建设用地', '国有建设用地', '集体经营性建设用地', '养殖用地', '荒山', '水域', '厂房', '宅基地'],
    typeIndex: -1,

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

    // 基建配套
    infraItems: [
      { key: 'electricity', icon: '⚡', label: '通电', enabled: true },
      { key: 'water', icon: '💧', label: '自来水', enabled: true },
      { key: 'network', icon: '📶', label: '网络', enabled: true },
      { key: 'sewage', icon: '🚽', label: '污水化粪池', enabled: false },
      { key: 'gas', icon: '🔥', label: '天燃气', enabled: false },
      { key: 'road', icon: '🛣️', label: '自建路', enabled: false }
    ],

    // 环境指标
    envItems: [
      { key: 'comfort', icon: '🌡️', label: '舒适度', enabled: false },
      { key: 'air', icon: '🌬️', label: '空气质量', enabled: false },
      { key: 'water_quality', icon: '💧', label: '水质', enabled: false },
      { key: 'noise', icon: '🔇', label: '噪声指数', enabled: false }
    ],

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
      this.setData({
        'form.province': loc.province,
        'form.city': loc.city || '',
        'form.district': loc.district || ''
      })
    }
  },

  onInput(e) {
    this.setData({ ['form.' + e.currentTarget.dataset.field]: e.detail.value })
  },

  onTypeChange(e) {
    this.setData({ typeIndex: e.detail.value, 'form.asset_type': this.data.typeOptions[e.detail.value] })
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

  toggleInfra(e) {
    const idx = e.currentTarget.dataset.index
    const items = this.data.infraItems.slice()
    items[idx].enabled = !items[idx].enabled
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
        // 通过后端代理反查地址（不在前端暴露地图 API Key）
        wx.request({
          url: getApp().globalData.baseUrl + '/api/wx/geocoder?lat=' + res.latitude + '&lng=' + res.longitude,
          success: (addrRes) => {
            const data = addrRes.data || {}
            const addr = data.address || {}
            if (data.success && addr.province) {
              this.setData({
                'form.province': addr.province || '',
                'form.city': addr.city || '',
                'form.district': addr.district || '',
                'form.address': addr.detail || this.data.form.address
              })
              // 免Key反查只能到城市级，区县缺失时引导地图选点补全
              if (!addr.district) {
                this.pickLocation(true)
              } else {
                wx.showToast({ title: '定位成功', icon: 'success' })
              }
            } else {
              this.pickLocation(true)
            }
          },
          fail: () => {
            wx.showToast({ title: '地址解析失败，请在地图上选点', icon: 'none' })
            this.pickLocation(true)
          }
        })
      },
      fail: (err) => {
        const msg = (err && err.errMsg) || ''
        if (msg.indexOf('auth') > -1) {
          wx.showModal({
            title: '需要定位权限',
            content: '请在设置中允许小程序获取位置信息，或直接在地图上选点',
            confirmText: '去设置',
            success: (r) => {
              if (r.confirm) wx.openSetting()
              else this.pickLocation(false)
            }
          })
        } else {
          wx.showToast({ title: '定位失败，请检查定位权限', icon: 'none' })
        }
      }
    })
  },

  // 微信原生地图选点（无需地图 Key），补全区县和详细地址
  pickLocation(auto) {
    const opts = {
      success: (res) => {
        this._gpsLat = res.latitude
        this._gpsLng = res.longitude
        const parsed = this.parseAddress(res.address || '')
        const patch = {}
        if (parsed.province) patch['form.province'] = parsed.province
        if (parsed.city) patch['form.city'] = parsed.city
        if (parsed.district) patch['form.district'] = parsed.district
        const detail = parsed.detail || res.address || res.name || ''
        if (detail) patch['form.address'] = detail
        this.setData(patch)
        wx.showToast({ title: '地址已填好', icon: 'success' })
      },
      fail: () => {
        if (!auto) wx.showToast({ title: '未选择位置', icon: 'none' })
      }
    }
    if (this._gpsLat && this._gpsLng) {
      opts.latitude = this._gpsLat
      opts.longitude = this._gpsLng
    }
    wx.chooseLocation(opts)
  },

  // 解析“四川省成都市崇州市街子镇xx村”为省/市/区县/详细地址
  parseAddress(text) {
    let rest = (text || '').trim()
    const result = { province: '', city: '', district: '', detail: '' }
    if (!rest) return result

    // 直辖市：省、市相同
    const municipality = rest.match(/^(北京市|上海市|天津市|重庆市)/)
    if (municipality) {
      result.province = municipality[1]
      result.city = municipality[1]
      rest = rest.slice(municipality[1].length)
    } else {
      const prov = rest.match(/^(.+?(?:省|自治区|特别行政区))/)
      if (prov) {
        result.province = prov[1]
        rest = rest.slice(prov[1].length)
      }
      const city = rest.match(/^(.+?(?:市|自治州|地区|盟))/)
      if (city) {
        result.city = city[1]
        rest = rest.slice(city[1].length)
      }
    }

    const district = rest.match(/^(.+?(?:区|县|自治县|旗|市))/)
    if (district) {
      result.district = district[1]
      rest = rest.slice(district[1].length)
    }

    result.detail = rest.trim()
    return result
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
      const infra = infraItems.filter(i => i.enabled).map(i => ({ key: i.key, icon: i.icon, label: i.label, status: '已通' }))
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

  // 图片上传：两步走（与 H5 AssetEditForm 同流程）
  // 1) POST /api/upload/r2 换取带 key 的 uploadUrl（服务端生成 key 并拼进 uploadUrl）
  // 2) wx.uploadFile 直传 R2
  // 修复 Bug：此前直传 /api/upload/r2/direct 没带 key 查询参数，服务端返回 400「缺少 key」
  uploadImage(filePath) {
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
