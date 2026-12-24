import { MedusaService } from "@medusajs/framework/utils"

/**
 * Minimal no-model service required by Module().
 * This module exists only to register a loader (see ./loaders/static-cache).
 */
class StaticCacheService extends MedusaService({}) {}

export default StaticCacheService