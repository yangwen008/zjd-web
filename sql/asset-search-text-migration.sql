-- 迁移：assets 表增加预计算搜索列 search_text，降低搜索时的 D1 行/列读取与 CPU
-- 执行方式：wrangler d1 execute zjd-main --file=./sql/asset-search-text-migration.sql
--
-- 说明：
--   1. search_text 在写入时由触发器自动拼接（标题+描述+地址+类型+联系人+基建/交通/权证文本）
--   2. 搜索查询只对 search_text 一列做 LIKE，避免每行拼接 13 个字段，列读取从 13 降到 1
--   3. 故意不含 raw_html（原始抓取页，体量巨大且无搜索价值，会拖慢查询并爆额度）
--   4. 所有写入路径（发布/编辑/爬虫导入/暂存）由触发器自动同步，无需改业务代码

-- 1. 新增预计算搜索列
ALTER TABLE assets ADD COLUMN search_text TEXT;

-- 2. 存量数据回填
UPDATE assets SET search_text = (
  COALESCE(asset_code,'') || ' ' || COALESCE(title,'') || ' ' || COALESCE(description,'') || ' ' ||
  COALESCE(location,'') || ' ' || COALESCE(province,'') || ' ' || COALESCE(city,'') || ' ' ||
  COALESCE(district,'') || ' ' || COALESCE(address,'') || ' ' || COALESCE(asset_type,'') || ' ' ||
  COALESCE(contact_name,'') || ' ' || COALESCE(infra_details,'') || ' ' ||
  COALESCE(transport_info,'') || ' ' || COALESCE(cert_info,'')
);

-- 3. 新增资产时自动维护 search_text
CREATE TRIGGER IF NOT EXISTS trg_assets_search_text_insert
AFTER INSERT ON assets
BEGIN
  UPDATE assets SET search_text = (
    COALESCE(NEW.asset_code,'') || ' ' || COALESCE(NEW.title,'') || ' ' || COALESCE(NEW.description,'') || ' ' ||
    COALESCE(NEW.location,'') || ' ' || COALESCE(NEW.province,'') || ' ' || COALESCE(NEW.city,'') || ' ' ||
    COALESCE(NEW.district,'') || ' ' || COALESCE(NEW.address,'') || ' ' || COALESCE(NEW.asset_type,'') || ' ' ||
    COALESCE(NEW.contact_name,'') || ' ' || COALESCE(NEW.infra_details,'') || ' ' ||
    COALESCE(NEW.transport_info,'') || ' ' || COALESCE(NEW.cert_info,'')
  ) WHERE id = NEW.id;
END;

-- 4. 更新资产时自动维护 search_text
--    SQLite 默认 recursive_triggers=off，触发器内的 UPDATE 不会递归触发自身，安全无死循环
CREATE TRIGGER IF NOT EXISTS trg_assets_search_text_update
AFTER UPDATE ON assets
BEGIN
  UPDATE assets SET search_text = (
    COALESCE(NEW.asset_code,'') || ' ' || COALESCE(NEW.title,'') || ' ' || COALESCE(NEW.description,'') || ' ' ||
    COALESCE(NEW.location,'') || ' ' || COALESCE(NEW.province,'') || ' ' || COALESCE(NEW.city,'') || ' ' ||
    COALESCE(NEW.district,'') || ' ' || COALESCE(NEW.address,'') || ' ' || COALESCE(NEW.asset_type,'') || ' ' ||
    COALESCE(NEW.contact_name,'') || ' ' || COALESCE(NEW.infra_details,'') || ' ' ||
    COALESCE(NEW.transport_info,'') || ' ' || COALESCE(NEW.cert_info,'')
  ) WHERE id = NEW.id;
END;
