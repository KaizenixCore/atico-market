import { MedusaService } from "@medusajs/framework/utils"
import SpecAttributeGroup from "./models/spec-attribute-group"
import SpecAttribute from "./models/spec-attribute"
import SpecAttributeValue from "./models/spec-attribute-value"
import ProductSpecAttributeValue from "./models/product-spec-attribute-value"

// Attribute types that can be used in storefront filters.
// The value is the derived filter UI kind:
//   - "list"  → checkbox list filter (select, multiselect, boolean)
//   - "range" → numeric range filter (number)
// text attributes are intentionally NOT filterable.
const FILTERABLE_TYPES: Record<string, "list" | "range"> = {
  select: "list",
  multiselect: "list",
  boolean: "list",
  number: "range",
}

class SpecAttributeService extends MedusaService({
  SpecAttributeGroup,
  SpecAttribute,
  SpecAttributeValue,
  ProductSpecAttributeValue,
}) {
  /**
   * Validate a spec_attribute before create/update.
   * Rule: if is_filterable = true, type must be select | multiselect | boolean.
   * If data.type is undefined (partial update), resolve the current type from DB.
   */
  async validateSpecAttribute(data: {
    id?: string
    type?: string
    is_filterable?: boolean
  }) {
    if (!data.is_filterable) return

    let type = data.type
    if (!type && data.id) {
      const existing = await this.retrieveSpecAttribute(data.id)
      type = existing?.type
    }

    if (type && !FILTERABLE_TYPES[type]) {
      throw new Error(
        "شاخصه‌های متنی قابل فیلتر نیستند، از نوع انتخابی استفاده کنید"
      )
    }
  }

  /**
   * Validate a product_spec_attribute_value before create/update.
   * Rules:
   *  - if the attribute is filterable (select|multiselect|boolean), custom_value is forbidden and value_id is required
   *  - if type != "multiselect" and an active row (deleted_at IS NULL) already exists for the same
   *    (product_id, spec_attribute_id) — excluding the current row on update — throw
   */
  async validateProductSpecAttributeValue(data: {
    id?: string
    product_id: string
    attribute_id: string
    value_id?: string | null
    custom_value?: string | null
    type?: string
    is_filterable?: boolean
  }) {
    const type = data.type
    const isFilterable = data.is_filterable

    if (isFilterable) {
      if (!type || !FILTERABLE_TYPES[type]) {
        throw new Error(
          "شاخصه‌های متنی قابل فیلتر نیستند، از نوع انتخابی استفاده کنید"
        )
      }
      if (data.custom_value) {
        throw new Error(
          "product_spec_attribute_value for a filterable attribute cannot have custom_value; value_id is required"
        )
      }
      if (!data.value_id) {
        throw new Error(
          "product_spec_attribute_value for a filterable attribute requires value_id"
        )
      }
    }

    // If type != "multiselect" and an active row exists for the same (product_id, attribute_id) → throw
    if (type && type !== "multiselect") {
      const existing = await this.listProductSpecAttributeValues({
        product_id: data.product_id,
        attribute_id: data.attribute_id,
      })
      const conflicting = existing.filter((r) => r.id !== data.id)
      if (conflicting.length > 0) {
        throw new Error(
          `A product_spec_attribute_value already exists for product_id=${data.product_id} and attribute_id=${data.attribute_id}. Use multiselect for multiple values.`
        )
      }
    }
  }

  /**
   * Validate creation of a spec_attribute_value for the given attribute.
   * Rules:
   *  - attribute must exist and be active → 404
   *  - only select | multiselect attributes can have values → 400
   *  - duplicate (attribute_id, value) or (attribute_id, slug) among ACTIVE rows → 409
   */
  async validateSpecAttributeValueCreation(data: {
    attribute_id: string
    value?: string
    slug?: string
  }) {
    const attrs = await this.listSpecAttributes({ id: data.attribute_id })
    const attr = attrs[0]
    if (!attr) {
      const err = new Error("شاخصه یافت نشد") as any
      err.status = 404
      throw err
    }
    if (attr.type !== "select" && attr.type !== "multiselect") {
      const err = new Error(
        "مقدار فقط برای شاخصه‌های نوع انتخابی (select) یا چند انتخابی (multiselect) قابل ایجاد است"
      ) as any
      err.status = 400
      throw err
    }
    // listSpecAttributeValues filters out soft-deleted rows automatically,
    // so a soft-deleted value never blocks creating a new one.
    if (data.value) {
      const dup = await this.listSpecAttributeValues({
        attribute_id: data.attribute_id,
        value: data.value,
      })
      if (dup.length > 0) {
        const err = new Error("این مقدار برای این شاخصه از قبل وجود دارد") as any
        err.status = 409
        throw err
      }
    }
    if (data.slug) {
      const dupSlug = await this.listSpecAttributeValues({
        attribute_id: data.attribute_id,
        slug: data.slug,
      })
      if (dupSlug.length > 0) {
        const err = new Error("این مقدار برای این شاخصه از قبل وجود دارد") as any
        err.status = 409
        throw err
      }
    }
    return attr
  }

  /**
   * Validate updating a spec_attribute_value (duplicate checks exclude the row being edited).
   */
  async validateSpecAttributeValueUpdate(data: {
    id: string
    value?: string
    slug?: string
  }) {
    const existing = await this.retrieveSpecAttributeValue(data.id)
    if (!existing) {
      const err = new Error("مقدار یافت نشد") as any
      err.status = 404
      throw err
    }
    if (data.value !== undefined && data.value !== existing.value) {
      const dup = await this.listSpecAttributeValues({
        attribute_id: existing.attribute_id,
        value: data.value,
      })
      if (dup.some((r: any) => r.id !== data.id)) {
        const err = new Error("این مقدار برای این شاخصه از قبل وجود دارد") as any
        err.status = 409
        throw err
      }
    }
    if (data.slug !== undefined && data.slug !== existing.slug) {
      const dupSlug = await this.listSpecAttributeValues({
        attribute_id: existing.attribute_id,
        slug: data.slug,
      })
      if (dupSlug.some((r: any) => r.id !== data.id)) {
        const err = new Error("این مقدار برای این شاخصه از قبل وجود دارد") as any
        err.status = 409
        throw err
      }
    }
    return existing
  }

  /**
   * Safe-delete guard: block deleting a value that is still linked to any product.
   */
  async ensureSpecAttributeValueNotLinked(valueId: string) {
    const links = await this.listProductSpecAttributeValues({ value_id: valueId })
    if (links.length > 0) {
      const err = new Error(
        `این مقدار به ${links.length} محصول متصل است و قابل حذف نیست`
      ) as any
      err.status = 409
      throw err
    }
  }

  /**
   * Safe soft-delete of a spec_attribute (with cascade to its values).
   * Steps:
   *  1) if the attribute is linked to any product (product_spec_attribute_value
   *     by attribute_id) → 409 and block
   *  2) otherwise soft-delete all ACTIVE values of the attribute, then the attribute
   *  3) return the number of soft-deleted values
   */
  async safeDeleteSpecAttribute(id: string) {
    // 1) product link guard
    const links = await this.listProductSpecAttributeValues({ attribute_id: id })
    if (links.length > 0) {
      const err = new Error(
        `این شاخصه به ${links.length} محصول متصل است و قابل حذف نیست`
      ) as any
      err.status = 409
      throw err
    }

    // 2) soft-delete active values first, then the attribute
    const values = await this.listSpecAttributeValues({ attribute_id: id })
    const valueIds = values.map((v: any) => v.id)
    if (valueIds.length > 0) {
      await this.softDeleteSpecAttributeValues(valueIds)
    }
    await this.softDeleteSpecAttributes([id])

    // 3) report how many values were soft-deleted
    return { deleted_values_count: valueIds.length }
  }
}

export default SpecAttributeService