import { loadEnv, defineConfig, Modules } from "@medusajs/framework/utils"

loadEnv(process.env.NODE_ENV || "development", process.cwd())

module.exports = defineConfig({
  projectConfig: {
    redisUrl: process.env.REDIS_URL,
    databaseUrl: process.env.DATABASE_URL,

    http: {
      storeCors: process.env.STORE_CORS!,
      adminCors: process.env.ADMIN_CORS!,
      authCors: process.env.AUTH_CORS!,
      jwtSecret: process.env.JWT_SECRET!,
      cookieSecret: process.env.COOKIE_SECRET!,
    },
  },

  // پنل پیش‌فرض انگلیسی Medusa ساخته و نمایش داده نشود
  admin: {
    disable: true,
  },

  modules: {
    [Modules.PAYMENT]: {
      resolve: "@medusajs/payment",
      options: {
        providers: [
          {
            resolve: "./src/modules/zarinpal",
            id: "zarinpal",
            options: {},
          },
        ],
      },
    },

    siteSettings: {
      resolve: "./src/modules/site-settings",
    },

    brand: {
      resolve: "./src/modules/brand",
    },

    content: {
      resolve: "./src/modules/content",
    },

    productAttributes: {
      resolve: "./src/modules/product-attributes",
    },

    specAttributes: {
      resolve: "./src/modules/spec-attributes",
    },

    relatedProducts: {
      resolve: "./src/modules/related-products",
    },

    staticCache: {
      resolve: "./src/modules/static-cache",
    },

    favorites: {
      resolve: "./src/modules/favorites",
    },

    modules: {
      resolve: "./src/modules/modules",
    },

    sms: {
      resolve: "./src/modules/sms",
    },

    productCost: {
      resolve: "./src/modules/product-cost",
    },

    supplier: {
      resolve: "./src/modules/supplier",
    },

    chat: {
      resolve: "./src/modules/chat",
    },

    // K1 — پایگاه دانش هوشمند آتیکو (kb_document)
    kb: {
      resolve: "./src/modules/kb",
    },
  },
})
