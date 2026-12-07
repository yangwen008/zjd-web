-- 为用户表补充「联系手机号」字段
-- 与登录手机号 phone（微信绑定、快捷登录用，只读）相互独立
-- 用户在设置页自行填写，供平台/管理员联系，管理员后台用户管理可见
ALTER TABLE users ADD COLUMN contact_phone TEXT;
