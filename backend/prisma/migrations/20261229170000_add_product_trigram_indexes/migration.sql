
-- Enable PostgreSQL trigram search support.
CREATE EXTENSION IF NOT EXISTS pg_trgm;

-- Support efficient partial product-name searches.
CREATE INDEX IF NOT EXISTS "Product_name_trgm_idx"
ON "Product" USING GIN ("name" gin_trgm_ops);

-- Support efficient partial SKU searches.
CREATE INDEX IF NOT EXISTS "Product_sku_trgm_idx"
ON "Product" USING GIN ("sku" gin_trgm_ops);

-- Support efficient partial brand searches.
CREATE INDEX IF NOT EXISTS "Product_brand_trgm_idx"
ON "Product" USING GIN ("brand" gin_trgm_ops);
