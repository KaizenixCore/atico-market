import Overview from "@modules/account/components/overview"
import { retrieveCustomer } from "@lib/data/customer"
import { listOrders } from "@lib/data/orders"

/**
 * Fallback UI for the @dashboard slot.
 *
 * SAFETY: unlike @dashboard/page.tsx this must NOT call notFound() — a default
 * is rendered for the slot even when the other slot (@login) is the one being
 * displayed, so a 404 here would take the whole /account page down for
 * anonymous visitors. With no customer we render nothing and let the account
 * layout display the @login slot instead (see account/layout.tsx).
 */
export default async function DashboardDefault() {
  const customer = await retrieveCustomer().catch(() => null)
  if (!customer) return null

  const orders = (await listOrders().catch(() => null)) || null
  return <Overview customer={customer} orders={orders} />
}
