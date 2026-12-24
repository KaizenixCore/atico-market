import { Metadata } from "next"
import ZarinpalResultClient from "./ZarinpalResultClient"

export const metadata: Metadata = {
  title: "نتیجه پرداخت",
}

interface Props {
  params: Promise<{ countryCode: string }>
  searchParams: Promise<{
    status?: string
    authority?: string
    ref_id?: string
    card_pan?: string
    error?: string
    order_id?: string
  }>
}

export default async function ZarinpalResultPage({ params, searchParams }: Props) {
  const { countryCode } = await params
  const { status, authority, ref_id, card_pan, error, order_id } = await searchParams

  return (
    <ZarinpalResultClient
      countryCode={countryCode}
      status={status}
      refId={ref_id}
      cardPan={card_pan}
      authority={authority}
      error={error}
      orderId={order_id}
    />
  )
}