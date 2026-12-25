
-- =========================================
-- 建立商品資料表
-- Table: products
-- =========================================

USE night_store;

CREATE TABLE IF NOT EXISTS products (
    id INT NOT NULL AUTO_INCREMENT,
    name VARCHAR(100) CHARACTER SET utf8mb4
        COLLATE utf8mb4_unicode_ci NOT NULL,
    description TEXT CHARACTER SET utf8mb4
        COLLATE utf8mb4_unicode_ci,
    price INT NOT NULL,
    image VARCHAR(255) CHARACTER SET utf8mb4
        COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    stock INT NOT NULL DEFAULT 0,
    category VARCHAR(50) CHARACTER SET utf8mb4
        COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    subcategory VARCHAR(50) CHARACTER SET utf8mb4
        COLLATE utf8mb4_unicode_ci DEFAULT NULL,
    PRIMARY KEY (id)
) ENGINE=InnoDB
  DEFAULT CHARSET=utf8mb4
  COLLATE=utf8mb4_unicode_ci;
