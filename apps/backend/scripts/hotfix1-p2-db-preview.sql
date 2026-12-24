-- PROD-HOTFIX-1 (P2 sub-item 4) — dangling localhost image rows
-- Generated 2026-09-07. Rollback file: this exact INSERT re-creates the rows.
-- Pre-change state (verified live):
--   row A (img_01M0T11KWY5DRH4MZ42SRB0DYC) localhost path → https://.../1787579906141-...webp  404 (file absent)
--   row B (img_01M0T11KWYJTKV6KXZP01ATTMP) localhost path → https://.../Aban-dress-851x1024.webp 404 (file absent)
--   row C (img_01M0X2MB4A8G7PYSG0278QFVJ9) localhost path → https://.../1787679057628-...jpeg   404 (file absent; the SAME
--        file already exists on the same product as a working public row:
--        https://api.aticomarket.com/static/1786067558617-images.jpeg → 200)
--   each affected product keeps ≥1 working image after removal.
SELECT 'img_01M0T11KWY5DRH4MZ42SRB0DYC'::text AS id, 'http://localhost:9000/static/1787579906141-60228f64dca4ecbeb62d43f604176e14f73ca950_1632091547.webp' AS url
UNION ALL SELECT 'img_01M0T11KWYJTKV6KXZP01ATTMP', 'http://localhost:9000/static/1787579906321-Aban-dress-851x1024.webp'
UNION ALL SELECT 'img_01M0X2MB4A8G7PYSG0278QFVJ9', 'http://localhost:9000/static/1787679057628-1786067558617-images.jpeg';