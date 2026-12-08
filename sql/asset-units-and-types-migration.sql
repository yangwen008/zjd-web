-- ============================================================
-- 资产单位 + 资产类型调整 迁移
-- 执行顺序：先在 Cloudflare D1 控制台执行本 SQL，再部署前端代码。
-- 回滚：DROP 两列 + 还原 asset_types 改名（见末尾注释）。
-- ============================================================

-- 1. 新增单位列（存量行自动填充默认值，不改动原有数值）
ALTER TABLE assets ADD COLUMN area_unit TEXT DEFAULT '亩';
ALTER TABLE assets ADD COLUMN price_unit TEXT DEFAULT '万元/年';

-- 2. 资产类型字典调整（asset_types 表）
--    种植 → 耕地；古宅 → 农房；集体经营性建设用地/经营性 → 商业
UPDATE asset_types SET name = '耕地', icon = '🌾', description = '耕地承包经营权流转' WHERE name = '种植';
UPDATE asset_types SET name = '农房', icon = '🏘️', description = '农村闲置农房使用权流转' WHERE name = '古宅';
UPDATE asset_types SET name = '商业', icon = '🏬', description = '商业用地经营权流转' WHERE name IN ('集体经营性建设用地', '经营性');

--    删除：茶园、宅基地（仅从可选字典移除，存量资产保留旧标签不迁移）
DELETE FROM asset_types WHERE name IN ('茶园', '宅基地');

--    补充清单中缺失的类型（INSERT OR IGNORE，已存在则跳过）
INSERT OR IGNORE INTO asset_types (name, icon, description, sort_order, active) VALUES
  ('耕地', '🌾', '耕地承包经营权流转', 1, 1),
  ('林地', '🌲', '林地承包经营权流转', 2, 1),
  ('果园', '🍊', '果园经营权流转', 3, 1),
  ('荒山', '⛰️', '荒山荒地流转', 4, 1),
  ('养殖用地', '🐟', '养殖用地经营权流转', 5, 1),
  ('水域', '🌊', '水域经营权流转', 6, 1),
  ('林盘', '🌿', '川西林盘保护性开发', 7, 1),
  ('农房', '🏘️', '农村闲置农房使用权流转', 8, 1),
  ('厂房', '🏭', '集体建设用地厂房流转', 9, 1),
  ('商铺', '🏪', '沿街商铺经营权流转', 10, 1),
  ('商业', '🏬', '商业用地经营权流转', 11, 1),
  ('集体建设用地', '🏗️', '集体建设用地使用权流转', 12, 1),
  ('国有建设用地', '🏛️', '国有建设用地使用权流转', 13, 1),
  ('古村落', '🏚️', '整村保护性开发流转', 14, 1),
  ('民宿群', '🏡', '已建成民宿群整体流转', 15, 1);

-- 3. 存量资产改名（与字典一致；茶园/宅基地按确认保留旧标签，不迁移）
UPDATE assets SET asset_type = '耕地' WHERE asset_type = '种植';
UPDATE assets SET asset_type = '农房' WHERE asset_type = '古宅';
UPDATE assets SET asset_type = '商业' WHERE asset_type IN ('集体经营性建设用地', '经营性');

-- ============================================================
-- 回滚参考（如需还原）：
--   ALTER TABLE assets DROP COLUMN area_unit;     -- SQLite 3.35+ 支持，D1 支持
--   ALTER TABLE assets DROP COLUMN price_unit;
--   UPDATE asset_types SET name='种植' WHERE name='耕地';
--   UPDATE asset_types SET name='古宅' WHERE name='农房';
--   UPDATE asset_types SET name='集体经营性建设用地' WHERE name='商业';
--   INSERT OR IGNORE INTO asset_types (name,icon,description,sort_order) VALUES ('茶园','🍵','茶园经营权流转',3),('宅基地','🏠','农村宅基地使用权流转',1);
--   UPDATE assets SET asset_type='种植' WHERE asset_type='耕地';
--   UPDATE assets SET asset_type='古宅' WHERE asset_type='农房';
--   UPDATE assets SET asset_type='集体经营性建设用地' WHERE asset_type='商业';
-- ============================================================
