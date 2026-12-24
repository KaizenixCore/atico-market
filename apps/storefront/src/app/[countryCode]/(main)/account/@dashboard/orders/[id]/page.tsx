import { Metadata } from "next"
import { retrieveOrder } from "@lib/data/orders"
import { notFound } from "next/navigation"
import OrderDetailPage from "@modules/account/components/order-detail-page"

type Props = {
  params: Promise<{ id: string }>
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const params = await props.params
  const order = await retrieveOrder(params.id).catch(() => null)

  if (!order) {
    notFound()
  }

  return {
    title: `جزئیات سفارش #${order.display_id} | آتیکو مارکت`,
    description: `مشاهده جزئیات سفارش شماره ${order.display_id}`,
  }
}

export default async function OrderDetailRoute(props: Props) {
  const params = await props.params
  const order = await retrieveOrder(params.id).catch(() => null)

  if (!order) {
    notFound()
  }

  return <OrderDetailPage order={order} />
}