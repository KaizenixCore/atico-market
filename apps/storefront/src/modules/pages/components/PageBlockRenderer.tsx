/**
 * G36 — thin page shim. The full renderer now lives in `ContentBlocks.tsx`
 * (variant-based); this file keeps the historical public API
 * (`PageBlockRenderer(props)` + `resolveHref`/`alignClass` exports) so the CMS
 * page route and any consumers are untouched. `variant="page"` behaviour is
 * byte-for-byte identical to the pre-G36 implementation.
 */
import { ContentBlocks } from "./ContentBlocks"

export { resolveHref, alignClass } from "./ContentBlocks"

export default ContentBlocks
