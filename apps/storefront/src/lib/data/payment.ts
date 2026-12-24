"use server"

import { sdk } from "@lib/config"
import { getAuthHeaders, getCacheOptions } from "./cookies"
import { HttpTypes } from "@medusajs/types"

export const listCartPaymentMethods = async (regionId: string) => {
  const headers = {
    ...(await getAuthHeaders()),
  }

  const next = {
    ...(await getCacheOptions("payment_providers")),
  }

  // Use our custom /store/payment/methods endpoint which reads from
  // store.metadata.payment_settings (the admin panel's source of truth)
  // instead of the core /store/payment-providers which reads from
  // region_payment_provider table and ignores admin toggle.
  return sdk.client
    .fetch<{ payment_methods: Array<{
      id: string;
      provider_id?: string;
      title: string;
      description: string;
      enabled: boolean;
      type: string;
      mode?: string;
    }> }>(
      `/store/payment/methods`,
      {
        method: "GET",
        headers,
        next,
        cache: "no-store",
      }
    )
    .then(({ payment_methods }) =>
      payment_methods
        .filter((m) => m.enabled)
        .map((m) => ({
          id: m.provider_id || m.id,
          title: m.title,
        }))
    )
    .catch(() => {
      return null
    })
}