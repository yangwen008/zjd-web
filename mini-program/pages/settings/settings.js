// pages/settings/settings.js — 用户设置（对齐 PC 端 UserEditForm self 模式）
const app = getApp()

// 与 PC 端 components/shared/UserEditForm.tsx 保持一致的角色口径
const BROKER_ROLES = ['broker', 'village_org']
const ORG_ROLES = ['village_org', 'broker', 'project_publisher', 'notary', 'lawyer']
const BIO_ROLES = ['village_org', 'project_publisher', 'fengshui']

const ROLE_LABELS = {
  buyer: '普通用户', user: '普通用户', broker: '合伙人', village_org: '村集体',
  project_publisher: '项目发布者', notary: '公证处', lawyer: '律师',
  fengshui: '风水师', data_editor: '数据录入员',
  admin: '平台运营', superadmin: '超级管理员'
}

const APPLY_STATUS = {
  pending: { label: '待审核', cls: 'pending' },
  approved: { label: '已通过', cls: 'approved' },
  rejected: { label: '已拒绝', cls: 'rejected' }
}

Page({
  data: {
    loading: true,
    loadError: '',
    saving: false,
    uploadingAvatar: false,
    uploadingLicense: false,

    // 原始资料（只读展示用）
    phone: '',
    role: 'user',
    roleLabel: '普通用户',
    verified: 0,
    wxOpenid: '',
    wxNickname: '',
    wxAvatar: '',

    // 可编辑表单字段
    nickname: '',
    realName: '',
    contactPhone: '',
    avatarUrl: '',
    avatarDisplay: '',
    bio: '',
    brokerRegion: '',
    brokerSpecialties: '',
    brokerBio: '',
    orgName: '',
    orgLicense: '',

    // 派生展示标志
    isBrokerRole: false,
    needsLicense: false,
    needsBio: false,
    licenseLabel: '营业执照',
    licenseHint: '',

    // 账号组与能力
    capabilities: [],
    linkedAccounts: [],
    hasMultipleAccounts: false,

    // 角色申请
    roleApplications: [],
    availableRoles: [],
    applyRoleIndex: 0,
    applyRoleLabel: '',
    applyReason: '',
    applyingRole: false
  },

  onLoad() {
    if (!app.globalData.token && !wx.getStorageSync('token')) {
      wx.showToast({ title: '请先登录', icon: 'none' })
      setTimeout(() => wx.navigateBack(), 800)
      return
    }
    this.loadProfile()
  },

  onShow() {
    // 从其他页返回时若已加载过则不重复请求
  },

  // 加载用户资料
  async loadProfile() {
    this.setData({ loading: true, loadError: '' })
    try {
      const res = await app.request({ url: '/api/dashboard/profile' })
      if (!res.success || !res.data) {
        this.setData({ loading: false, loadError: res.error || '加载失败' })
        return
      }
      const d = res.data
      const role = d.role || 'user'
      // 按有效角色（账号组 + 已审核通过的附加角色）决定展示哪些资料项
      const effectiveRoles = (d.roles && d.roles.length) ? d.roles : [role]
      const isBrokerRole = effectiveRoles.some((r) => BROKER_ROLES.indexOf(r) >= 0)
      const needsLicense = effectiveRoles.some((r) => ORG_ROLES.indexOf(r) >= 0)
      const needsBio = effectiveRoles.some((r) => BIO_ROLES.indexOf(r) >= 0)
      const isVillage = effectiveRoles.indexOf('village_org') >= 0
      // 头部优先展示能力角色（如「合伙人」），没有业务角色时回退到普通用户
      const caps = d.capabilities || []
      const roleLabel = caps.length
        ? caps.map((c) => c.label).join(' · ')
        : (d.role_label || ROLE_LABELS[role] || '普通用户')
      this.setData({
        loading: false,
        phone: d.phone || '',
        role,
        roleLabel,
        verified: d.verified || 0,
        wxOpenid: d.wx_openid || '',
        wxNickname: d.wx_nickname || '',
        wxAvatar: d.wx_avatar || '',
        nickname: d.nickname || '',
        realName: d.real_name || '',
        contactPhone: d.contact_phone || '',
        avatarUrl: d.avatar_url || '',
        avatarDisplay: app.fullUrl(d.avatar_url || ''),
        bio: d.bio || '',
        brokerRegion: d.broker_region || '',
        brokerSpecialties: d.broker_specialties || '',
        brokerBio: d.broker_bio || '',
        orgName: d.org_name || '',
        orgLicense: d.org_license || '',
        isBrokerRole,
        needsLicense,
        needsBio,
        licenseLabel: isVillage ? '村委授权书' : '营业执照',
        licenseHint: isVillage
          ? '上传村委盖章的授权书，管理员审核通过后即可发布「村委直发」资产'
          : '上传营业执照扫描件，有助于提升账号可信度和审核通过率',
        capabilities: (d.capabilities || []).map((c) => ({
          role: c.role,
          label: c.label,
          source: c.source,
          sourceLabel: c.source === 'current' ? '当前账号' : '关联账号'
        })),
        linkedAccounts: (d.linked_accounts || []).map((a) => ({
          id: a.id,
          nickname: a.nickname,
          role_labels: a.role_labels || [],
          is_current: a.is_current,
          providerText: (a.provider_labels && a.provider_labels.length ? a.provider_labels.join(' / ') : '未绑定微信')
            + (a.phone_masked ? ' · ' + a.phone_masked : '')
        })),
        hasMultipleAccounts: !!d.has_multiple_accounts
      })
      this.loadRoleData()
    } catch (e) {
      this.setData({ loading: false, loadError: (e && e.message) || '网络异常，请重试' })
    }
  },

  // 角色申请记录与可申请角色
  async loadRoleData() {
    try {
      const res = await app.request({ url: '/api/auth/role-apply' })
      if (!res.success) return
      const applications = (res.applications || []).map((a) => {
        const meta = APPLY_STATUS[a.status] || { label: a.status, cls: '' }
        return Object.assign({}, a, { statusLabel: meta.label, statusClass: meta.cls })
      })
      const availableRoles = res.available_roles || []
      this.setData({
        roleApplications: applications,
        availableRoles,
        applyRoleIndex: 0,
        applyRoleLabel: availableRoles[0] ? availableRoles[0].label : ''
      })
    } catch (e) {
      // 角色申请数据加载失败不影响资料编辑
    }
  },

  retryLoad() {
    this.loadProfile()
  },

  /* ── 输入绑定 ── */
  onNicknameInput(e) { this.setData({ nickname: e.detail.value }) },
  onRealNameInput(e) { this.setData({ realName: e.detail.value }) },
  onContactPhoneInput(e) { this.setData({ contactPhone: e.detail.value }) },
  onBioInput(e) { this.setData({ bio: e.detail.value }) },
  onBrokerRegionInput(e) { this.setData({ brokerRegion: e.detail.value }) },
  onBrokerSpecialtiesInput(e) { this.setData({ brokerSpecialties: e.detail.value }) },
  onBrokerBioInput(e) { this.setData({ brokerBio: e.detail.value }) },
  onOrgNameInput(e) { this.setData({ orgName: e.detail.value }) },

  /* ── 角色申请 ── */
  onApplyRoleChange(e) {
    const index = Number(e.detail.value) || 0
    const role = this.data.availableRoles[index]
    this.setData({ applyRoleIndex: index, applyRoleLabel: role ? role.label : '' })
  },

  onApplyReasonInput(e) { this.setData({ applyReason: e.detail.value }) },

  async submitRoleApply() {
    if (this.data.applyingRole) return
    const role = this.data.availableRoles[this.data.applyRoleIndex]
    if (!role) {
      wx.showToast({ title: '暂无可申请角色', icon: 'none' })
      return
    }
    this.setData({ applyingRole: true })
    try {
      const res = await app.request({
        url: '/api/auth/role-apply',
        method: 'POST',
        data: { role: role.role, reason: this.data.applyReason }
      })
      if (!res.success) {
        wx.showToast({ title: res.error || '提交失败', icon: 'none' })
        return
      }
      wx.showToast({ title: res.message || '已提交申请', icon: 'none' })
      this.setData({ applyReason: '' })
      this.loadRoleData()
    } catch (e) {
      wx.showToast({ title: '提交失败，请重试', icon: 'none' })
    } finally {
      this.setData({ applyingRole: false })
    }
  },

  /* ── 头像选择与上传 ── */
  chooseAvatar() {
    if (this.data.uploadingAvatar) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file) return
        if (file.size > 5 * 1024 * 1024) {
          wx.showToast({ title: '头像不能超过 5MB', icon: 'none' })
          return
        }
        this.uploadAvatar(file.tempFilePath)
      }
    })
  },

  async uploadAvatar(filePath) {
    this.setData({ uploadingAvatar: true })
    try {
      const url = await this.uploadImage(filePath)
      if (url) {
        this.setData({ avatarUrl: url, avatarDisplay: app.fullUrl(url) })
        wx.showToast({ title: '头像已上传，请保存', icon: 'none' })
      } else {
        wx.showToast({ title: '上传失败，请重试', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '上传失败，请重试', icon: 'none' })
    } finally {
      this.setData({ uploadingAvatar: false })
    }
  },

  /* ── 营业执照/授权书选择与上传 ── */
  chooseLicense() {
    if (this.data.uploadingLicense) return
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      sizeType: ['compressed'],
      sourceType: ['album', 'camera'],
      success: (res) => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file) return
        if (file.size > 10 * 1024 * 1024) {
          wx.showToast({ title: '文件不能超过 10MB', icon: 'none' })
          return
        }
        this.uploadLicense(file.tempFilePath)
      }
    })
  },

  removeLicense() {
    this.setData({ orgLicense: '' })
  },

  async uploadLicense(filePath) {
    this.setData({ uploadingLicense: true })
    try {
      const url = await this.uploadImage(filePath)
      if (url) {
        this.setData({ orgLicense: url })
        wx.showToast({ title: '上传成功，请保存', icon: 'none' })
      } else {
        wx.showToast({ title: '上传失败，请重试', icon: 'none' })
      }
    } catch (e) {
      wx.showToast({ title: '上传失败，请重试', icon: 'none' })
    } finally {
      this.setData({ uploadingLicense: false })
    }
  },

  // R2 两步上传（与 pages/asset/publish.js 同流程）
  uploadImage(filePath) {
    return new Promise((resolve, reject) => {
      const rawName = filePath.split('/').pop() || 'image.jpg'
      let ext = rawName.includes('.') ? rawName.split('.').pop().toLowerCase() : 'jpg'
      if (['jpg', 'jpeg', 'png', 'gif', 'webp'].indexOf(ext) < 0) ext = 'jpg'
      const contentType = 'image/' + (ext === 'jpg' ? 'jpeg' : ext)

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
  },

  /* ── 保存 ── */
  async save() {
    if (this.data.saving) return
    const nickname = (this.data.nickname || '').trim()
    if (!nickname) {
      wx.showToast({ title: '昵称不能为空', icon: 'none' })
      return
    }
    const contactPhone = (this.data.contactPhone || '').trim()
    if (contactPhone && !/^1\d{10}$/.test(contactPhone)) {
      wx.showToast({ title: '联系手机号格式不正确', icon: 'none' })
      return
    }
    this.setData({ saving: true })
    try {
      const body = {
        nickname,
        real_name: this.data.realName,
        avatar_url: this.data.avatarUrl,
        contact_phone: contactPhone
      }
      if (this.data.isBrokerRole) {
        body.broker_region = this.data.brokerRegion
        body.broker_specialties = this.data.brokerSpecialties
        body.broker_bio = this.data.brokerBio
      }
      if (this.data.needsBio) {
        body.bio = this.data.bio
      }
      if (this.data.needsLicense) {
        body.org_name = this.data.orgName
        body.org_license = this.data.orgLicense
      }

      const res = await app.request({ url: '/api/dashboard/profile', method: 'PUT', data: body })
      if (!res.success) {
        wx.showToast({ title: res.error || '保存失败', icon: 'none' })
        return
      }

      // 同步更新本地登录态（globalData + storage），让「我的」页等刷新显示
      this.syncLocalUser(body)

      wx.showToast({ title: '保存成功', icon: 'success' })
      setTimeout(() => wx.navigateBack(), 800)
    } catch (e) {
      wx.showToast({ title: (e && e.message) || '保存失败', icon: 'none' })
    } finally {
      this.setData({ saving: false })
    }
  },

  // 把本次修改的字段合并回本地 user 缓存
  syncLocalUser(updated) {
    const local = (app.globalData.user && typeof app.globalData.user === 'object')
      ? app.globalData.user
      : (wx.getStorageSync('user') || {})
    const merged = Object.assign({}, local, {
      nickname: updated.nickname,
      avatar_url: updated.avatar_url,
      real_name: updated.real_name,
      contact_phone: updated.contact_phone,
      broker_region: updated.broker_region,
      broker_specialties: updated.broker_specialties,
      broker_bio: updated.broker_bio,
      bio: updated.bio,
      org_name: updated.org_name,
      org_license: updated.org_license
    })
    // 清理 undefined 字段（避免写入 "undefined" 字符串）
    Object.keys(merged).forEach((k) => { if (merged[k] === undefined) delete merged[k] })
    app.globalData.user = merged
    wx.setStorageSync('user', merged)
  }
})
