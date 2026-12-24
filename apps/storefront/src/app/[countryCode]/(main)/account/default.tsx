/**
 * Fallback for the implicit `children` slot of the account parallel-route
 * layout. The layout renders the @dashboard / @login slots itself, so the
 * children slot is always empty — but the file must exist so the router can
 * resolve the slot on navigations that do not match it.
 */
export default function AccountDefault() {
  return null
}
