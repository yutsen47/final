
-- =========================================
-- 商品資料測試與查詢
-- Database: night_store
-- =========================================

USE night_store;

-- 1. 查詢商品總筆數，預期為 48
SELECT COUNT(*) AS total_products
FROM products;

-- 2. 查看所有商品
SELECT *
FROM products
ORDER BY id;

-- 3. 查看商品基本資訊
SELECT id, name, price, stock
FROM products
ORDER BY id;

-- 4. 查看商品分類及數量
SELECT category, subcategory, COUNT(*) AS product_count
FROM products
GROUP BY category, subcategory
ORDER BY category, subcategory;

-- 5. 查詢有庫存的商品
SELECT id, name, stock
FROM products
WHERE stock > 0;

-- 6. 查詢缺貨商品
SELECT id, name, stock
FROM products
WHERE stock = 0;

-- 7. 修改指定商品庫存（測試用）
-- 範例：將商品 ID 5 的庫存改為 10
-- UPDATE products
-- SET stock = 10
-- WHERE id = 5;

-- 8. 查詢指定商品
SELECT *
FROM products
WHERE id = 5;
