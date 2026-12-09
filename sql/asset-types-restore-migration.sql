-- 迁移：恢复发布端缺失的资产类型选项，与数据库存量实际值对齐
-- 执行方式：wrangler d1 execute zjd-main --remote --file=./sql/asset-types-restore-migration.sql
--
-- 背景：asset-units-and-types-migration.sql 曾从 asset_types 字典删除「茶园」「宅基地」，
--       但存量资产保留了这些旧标签；爬虫还导入了「古宅群」「其他」。
--       导致发布端选不到这些类型，与数据库实际值不一致。
-- 本迁移用 UPSERT 把它们加回字典（无论之前是 DELETE 还是 active=0 软删，都恢复为 active=1）。

INSERT INTO asset_types (name, icon, description, sort_order, active) VALUES
  ('茶园',   '🍵', '茶园经营权流转',         16, 1),
  ('宅基地', '🏠', '农村宅基地使用权流转',   17, 1),
  ('古宅群', '🏚️', '古宅群保护性开发流转',   18, 1),
  ('其他',   '🏞️', '其他类型资源流转',       19, 1)
ON CONFLICT(name) DO UPDATE SET
  icon = excluded.icon,
  description = excluded.description,
  sort_order = excluded.sort_order,
  active = 1;

-- 验证：SELECT name, active FROM asset_types ORDER BY sort_order;
