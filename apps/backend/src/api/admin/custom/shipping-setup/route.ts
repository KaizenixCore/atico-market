import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  Modules,
} from "@medusajs/framework/utils";
import { createShippingOptionsWorkflow } from "@medusajs/medusa/core-flows";

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const container = req.scope;
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const fulfillmentModuleService = container.resolve(
    ModuleRegistrationName.FULFILLMENT
  );

  logger.info("[shipping-setup] Starting Iran shipping setup...");

  try {
    // 1. Find existing stock location
    const { data: stockLocations } = await query.graph({
      entity: "stock_location",
      fields: ["id"],
    });

    if (!stockLocations?.length) {
      return res.status(400).json({
        success: false,
        message: "No stock location found. Run initial seed first.",
      });
    }

    const stockLocation = stockLocations[0];

    // 2. Find existing shipping profile
    const { data: shippingProfiles } = await query.graph({
      entity: "shipping_profile",
      fields: ["id"],
    });

    if (!shippingProfiles?.length) {
      return res.status(400).json({
        success: false,
        message: "No shipping profile found.",
      });
    }

    const shippingProfile = shippingProfiles[0];

    // 3. Create fulfillment set with service zone for Iran
    const fulfillmentSet =
      await fulfillmentModuleService.createFulfillmentSets({
        name: "Iran Warehouse Delivery",
        type: "shipping",
        service_zones: [
          {
            name: "Iran",
            geo_zones: [
              {
                country_code: "ir",
                type: "country",
              },
            ],
          },
        ],
      });

    const serviceZoneId = fulfillmentSet.service_zones[0].id;

    // 4. Link fulfillment set to stock location
    await link.create({
      [Modules.STOCK_LOCATION]: {
        stock_location_id: stockLocation.id,
      },
      [Modules.FULFILLMENT]: {
        fulfillment_set_id: fulfillmentSet.id,
      },
    });

    // 5. Also link to the existing European fulfillment set if not already linked
    // Check existing fulfillment sets
    const { data: existingFulfillmentSets } = await query.graph({
      entity: "fulfillment_set",
      fields: ["id", "name"],
    });

    const europeSet = existingFulfillmentSets.find(
      (fs: any) => fs.name === "European Warehouse delivery"
    );

    if (europeSet) {
      // Link European set to stock location too (if not already)
      await link.create({
        [Modules.STOCK_LOCATION]: {
          stock_location_id: stockLocation.id,
        },
        [Modules.FULFILLMENT]: {
          fulfillment_set_id: europeSet.id,
        },
      });
    }

    // 6. Create shipping options for Iran
    await createShippingOptionsWorkflow(container).run({
      input: [
        {
          name: "ارسال عادی",
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: serviceZoneId,
          shipping_profile_id: shippingProfile.id,
          type: {
            label: "عادی",
            description: "ارسال ۳ تا ۵ روز کاری",
            code: "standard",
          },
          prices: [
            {
              currency_code: "irr",
              amount: 150000, // 15,000 تومان
            },
          ],
          rules: [
            {
              attribute: "enabled_in_store",
              value: "true",
              operator: "eq",
            },
            {
              attribute: "is_return",
              value: "false",
              operator: "eq",
            },
          ],
        },
        {
          name: "ارسال سریع",
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: serviceZoneId,
          shipping_profile_id: shippingProfile.id,
          type: {
            label: "سریع",
            description: "ارسال ۱ روز کاری",
            code: "express",
          },
          prices: [
            {
              currency_code: "irr",
              amount: 350000, // 35,000 تومان
            },
          ],
          rules: [
            {
              attribute: "enabled_in_store",
              value: "true",
              operator: "eq",
            },
            {
              attribute: "is_return",
              value: "false",
              operator: "eq",
            },
          ],
        },
        {
          name: "ارسال رایگان",
          price_type: "flat",
          provider_id: "manual_manual",
          service_zone_id: serviceZoneId,
          shipping_profile_id: shippingProfile.id,
          type: {
            label: "رایگان",
            description: "ارسال ۵ تا ۷ روز کاری - رایگان",
            code: "free",
          },
          prices: [
            {
              currency_code: "irr",
              amount: 0, // رایگان
            },
          ],
          rules: [
            {
              attribute: "enabled_in_store",
              value: "true",
              operator: "eq",
            },
            {
              attribute: "is_return",
              value: "false",
              operator: "eq",
            },
          ],
        },
      ],
    });

    logger.info("[shipping-setup] Iran shipping setup completed successfully!");

    return res.status(200).json({
      success: true,
      message:
        "Iran shipping options created successfully. Fulfillment set ID: " +
        fulfillmentSet.id,
    });
  } catch (error: any) {
    logger.error("[shipping-setup] Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "An error occurred during shipping setup.",
    });
  }
}