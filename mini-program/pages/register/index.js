// pages/register/index.js — 注册页（手机号 + 密码 + 昵称，支持角色申请）
const app = getApp()

Page({
  data: {
    phone: '',
    nickname: '',
    password: '',
    roleIndex: 0,
    // 与后端 /api/auth/register 的 validRoles 对齐（user 无需审核）
    roleOptions: [
      { key: 'user', label: '普通用户', needReview: false },
      { key: 'broker', label: '合伙人', needReview: true },
      { key: 'village_org', label: '村集体', needReview: true },
      { key: 'project_publisher', label: '项目发布者', needReview: true },
      { key: 'notary', label: '公证处', needReview: true },
      { key: 'lawyer', label: '律师', needReview: true },
      { key: 'fengshui', label: '风水师', needReview: true }
    ],
    applyReason: '',
    showReason: false,
    submitting: false
  },

  onPhoneInput(e) { this.setData({ phone: e.detail.value }) },
  onNicknameInput(e) { this.setData({ nickname: e.detail.value }) },
  onPasswordInput(e) { this.setData({ password: e.detail.value }) },
  onReasonInput(e) { this.setData({ applyReason: e.detail.value }) },

  onRoleChange(e) {
    const idx = parseInt(e.detail.value)
    const role = this.data.roleOptions[idx]
    this.setData({ roleIndex: idx, showReason: role.needReview })
  },

  validate() {
    const { phone, nickname, password } = this.data
    if (!/^1[3-9]\d{9}$/.test(phone)) {
      wx.showToast({ title: '请输入正确的手机号', icon: 'none' }); return false
    }
    if (!nickname || nickname.length < 2) {
      wx.showToast({ title: '昵称至少2个字符', icon: 'none' }); return false
    }
    if (password.length < 8 || !/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
      wx.showToast({ title: '密码需8位以上且含大小写字母和数字', icon: 'none' }); return false
    }
    return true
  },

  async submitRegister() {
    if (this.data.submitting) return
    if (!this.validate()) return

    const { phone, nickname, password, roleOptions, roleIndex, applyReason } = this.data
    const role = roleOptions[roleIndex]

    this.setData({ submitting: true })
    try {
      const data = {
        phone,
        nickname,
        password,
        role_apply: role.key
      }
      if (role.needReview && applyReason.trim()) {
        data.apply_reason = applyReason.trim()
      }

      const res = await app.request({ url: '/api/auth/register', method: 'POST', data })

      if (res.success && res.pending) {
        // 需要审核：提示后回登录页
        wx.showModal({
          title: '注册成功',
          content: res.message || '账号正在审核中，审核通过后即可登录。',
          showCancel: false,
          success: () => this.backToLogin()
        })
        return
      }

      if (res.success && res.token) {
        // 普通用户：自动登录（与登录页 saveLogin 同逻辑）
        app.globalData.token = res.token
        app.globalData.user = res.user || null
        wx.setStorageSync('token', res.token)
        wx.setStorageSync('user', res.user || null)
        wx.showToast({ title: '注册成功', icon: 'success' })
        setTimeout(() => wx.switchTab({ url: '/pages/index/index' }), 800)
        return
      }

      wx.showToast({ title: res.error || '注册失败', icon: 'none' })
    } catch (err) {
      wx.showToast({ title: '注册失败，请重试', icon: 'none' })
    } finally {
      this.setData({ submitting: false })
    }
  },

  goLogin() {
    this.backToLogin()
  },

  // 返回登录页（带兜底：直达注册页无上级页面时跳转登录页）
  backToLogin() {
    const pages = getCurrentPages()
    if (pages.length > 1) wx.navigateBack()
    else wx.redirectTo({ url: '/pages/login/index' })
  }
})
