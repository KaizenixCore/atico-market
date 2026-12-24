import StaticCacheService from "./service"
import staticCacheLoader from "./loaders/static-cache"
import { Module } from "@medusajs/framework/utils"

export const STATIC_CACHE_MODULE = "staticCache"

export default Module(STATIC_CACHE_MODULE, {
  service: StaticCacheService,
  loaders: [staticCacheLoader],
})