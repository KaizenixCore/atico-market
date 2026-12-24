-- ROLLBACK for hotfix1-p2: re-insert the three removed dangling image rows.
INSERT INTO image (id, url, product_id, created_at, updated_at) VALUES
('img_01M0T11KWY5DRH4MZ42SRB0DYC','http://localhost:9000/static/1787579906141-60228f64dca4ecbeb62d43f604176e14f73ca950_1632091547.webp','prod_01KZVJGKXP66PAM2PZXR0XS20G', now(), now()),
('img_01M0T11KWYJTKV6KXZP01ATTMP','http://localhost:9000/static/1787579906321-Aban-dress-851x1024.webp','prod_01KZVJGKXP66PAM2PZXR0XS20G', now(), now()),
('img_01M0X2MB4A8G7PYSG0278QFVJ9','http://localhost:9000/static/1787679057628-1786067558617-images.jpeg','prod_01KZCXS4VEK14AKSBQZS422PFR', now(), now());