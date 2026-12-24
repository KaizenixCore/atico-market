import { model } from "@medusajs/framework/utils"

const Favorite = model.define("favorite", {
  id: model.id({ prefix: "fave" }).primaryKey(),
  customer_id: model.text().index("IDX_favorite_customer_id"),
  product_id: model.text().index("IDX_favorite_product_id"),
})

export default Favorite