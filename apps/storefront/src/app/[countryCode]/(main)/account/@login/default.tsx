import LoginTemplate from "@modules/account/templates/login-template"

/**
 * Fallback UI for the @login slot.
 *
 * Parallel-route slots need a `default.tsx`: when a navigation does not match
 * the slot (e.g. a hard navigation to /account, or a soft navigation away and
 * back), Next renders the slot's default instead of failing to resolve it.
 * Without it the request blew up with
 * `Invariant: Expected clientReferenceManifest to be defined` — which is what
 * broke /account once a catch-all route existed at the same level.
 *
 * Mirrors @login/page.tsx so a logged-out visit renders the login template.
 */
export default function LoginDefault() {
  return <LoginTemplate />
}
