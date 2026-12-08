-- 地理反查缓存（按约110米格点），减少腾讯地图 WebServiceAPI 调用量
-- 部署前需在 D1 执行：wrangler d1 execute zjd-main --remote --file=sql/add-geocode-cache.sql
CREATE TABLE IF NOT EXISTS geocode_cache (
  grid_key   TEXT PRIMARY KEY,
  province   TEXT,
  city       TEXT,
  district   TEXT,
  detail     TEXT,
  updated_at TEXT DEFAULT (datetime('now'))
);
