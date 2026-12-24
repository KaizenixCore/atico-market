import { getPublicBackendUrl } from "@lib/public-urls"

// Server-side requests can reach Medusa before the public reverse proxy starts.
export function getServerBackendUrl(): string {
  return process.env.MEDUSA_BACKEND_URL?.trim().replace(/\/+$/, "") || getPublicBackendUrl()
}
