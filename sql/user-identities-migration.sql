-- 微信身份与账号组迁移
-- 原则：不合并账号、不迁移业务数据；同一 unionid 的多个账号只在读取时合并能力
-- 执行顺序：先在本文件全部执行成功，再部署新代码

CREATE TABLE IF NOT EXISTS user_identities (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id    INTEGER NOT NULL,
  provider   TEXT NOT NULL,              -- mini(小程序) / gzh(公众号) / open(开放平台网站应用) / wechat_legacy(历史无法区分)
  openid     TEXT NOT NULL,
  unionid    TEXT,
  nickname   TEXT,
  avatar     TEXT,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_identities_provider_openid ON user_identities(provider, openid);
CREATE INDEX IF NOT EXISTS idx_user_identities_user ON user_identities(user_id);
CREATE INDEX IF NOT EXISTS idx_user_identities_unionid ON user_identities(unionid);

-- 回填：小程序创建的账号（openid 与 wx_openid 相同）
INSERT OR IGNORE INTO user_identities (user_id, provider, openid, unionid)
SELECT id, 'mini', wx_openid, NULLIF(wx_unionid, '')
FROM users
WHERE wx_openid IS NOT NULL AND wx_openid <> ''
  AND openid IS NOT NULL AND openid <> '' AND openid = wx_openid;

-- 回填：公众号 / 开放平台创建的账号（历史数据无法区分来源，统一标记为 wechat_legacy）
-- 下次该用户从对应入口登录时，会按 openid 命中并把 provider 纠正为 gzh / open
INSERT OR IGNORE INTO user_identities (user_id, provider, openid, unionid)
SELECT id, 'wechat_legacy', wx_openid, NULLIF(wx_unionid, '')
FROM users
WHERE wx_openid IS NOT NULL AND wx_openid <> ''
  AND (openid IS NULL OR openid = '' OR openid <> wx_openid);

-- 用户多角色申请表：一个账号除主角色 users.role 外，可叠加多个审核通过的业务角色
CREATE TABLE IF NOT EXISTS user_roles (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id       INTEGER NOT NULL,
  role          TEXT NOT NULL,
  status        TEXT DEFAULT 'pending', -- pending/approved/rejected
  apply_reason  TEXT,
  review_note   TEXT,
  reviewer_id   INTEGER,
  reviewed_at   TEXT,
  created_at    TEXT DEFAULT (datetime('now')),
  updated_at    TEXT DEFAULT (datetime('now')),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_user_roles_user_role ON user_roles(user_id, role);
CREATE INDEX IF NOT EXISTS idx_user_roles_user ON user_roles(user_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_status ON user_roles(status, created_at DESC);

-- 上线前审计（只读，建议先执行确认无脏数据）：
-- 1) 同一 unionid 对应多个账号
-- SELECT wx_unionid, COUNT(*) AS cnt, GROUP_CONCAT(id) AS user_ids
-- FROM users WHERE wx_unionid IS NOT NULL AND wx_unionid <> ''
-- GROUP BY wx_unionid HAVING cnt > 1;
-- 2) 重复手机号
-- SELECT phone, COUNT(*) AS cnt, GROUP_CONCAT(id) AS user_ids
-- FROM users WHERE phone IS NOT NULL AND phone <> ''
-- GROUP BY phone HAVING cnt > 1;
