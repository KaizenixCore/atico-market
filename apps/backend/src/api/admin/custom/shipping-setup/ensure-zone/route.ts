import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  Modules,
} from "@medusajs/framework/utils";

export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const container = req.scope;
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const fulfillmentModuleService = container.resolve(
    ModuleRegistrationName.FULFILLMENT
  );

  try {
    // 1. Find existing stock location
    const { data: stockLocations } = await query.graph({
      entity: "stock_location",
      fields: ["id", "name"],
    });

    if (!stockLocations?.length) {
      return res.status(400).json({
        success: false,
        message: "No stock location found. Run initial seed first.",
      });
    }

    const stockLocation = stockLocations[0];

    // 2. Check if Iran service zone already exists
    const { data: fulfillmentSets } = await query.graph({
      entity: "fulfillment_set",
      fields: [
        "id",
        "name",
        "service_zones.id",
        "service_zones.name",
        "service_zones.geo_zones.id",
        "service_zones.geo_zones.country_code",
        "service_zones.geo_zones.type",
      ],
    });

    // Look for an existing Iran zone across all fulfillment sets
    for (const fs of fulfillmentSets || []) {
      const iranZone = (fs as any).service_zones?.find(
        (z: any) =>
          z.name === "Iran" ||
          z.geo_zones?.some(
            (gz: any) =>
              gz.country_code === "ir" && gz.type === "country"
          )
      );
      if (iranZone) {
        logger.info(
          `[ensure-zone] Found existing Iran zone: ${iranZone.id} in set: ${fs.id}`
        );
        return res.status(200).json({
          success: true,
          service_zone_id: iranZone.id,
          message: "Iran service zone already exists.",
        });
      }
    }

    // 3. No Iran zone exists — create a new fulfillment set with Iran zone
    logger.info("[ensure-zone] No Iran zone found. Creating new fulfillment set...");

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

    logger.info(
      `[ensure-zone] Created Iran zone: ${serviceZoneId} in set: ${fulfillmentSet.id}`
    );

    return res.status(200).json({
      success: true,
      service_zone_id: serviceZoneId,
      message:
        "Iran service zone created successfully. Fulfillment set ID: " +
        fulfillmentSet.id,
    });
  } catch (error: any) {
    logger.error("[ensure-zone] Error:", error);
    return res.status(500).json({
      success: false,
      message: error.message || "An error occurred while ensuring the zone.",
    });
  }
}