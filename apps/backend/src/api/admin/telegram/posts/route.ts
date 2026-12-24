import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MODULES_MODULE } from "../../../../modules/modules";

/**
 * GET /admin/telegram/posts?limit=50 — تاریخچهٔ ارسال محصولات
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve(MODULES_MODULE);
  const limit = req.query?.limit ? Number(req.query.limit) : 50;
  const offset = req.query?.offset ? Number(req.query.offset) : 0;
  res.json(await service.listPostLogs({ limit, offset }));
}