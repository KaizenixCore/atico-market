import { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs"
import { join } from "path"

/**
 * ============================================================
 * /admin/custom/maintenance/auto-clean
 *
 * Manages the auto-clean scheduled job toggle.
 * Stores the enabled/disabled state in a local JSON file.
 * ============================================================
 */

interface AutoCleanConfig {
  enabled: boolean
  daysThreshold: number
  cleanHour: number
  cleanMinute: number
  lastRun?: string
  nextRun?: string
}

const STORAGE_DIR = process.env.MEDUSA_STORAGE_DIR
  ? join(process.env.MEDUSA_STORAGE_DIR)
  : join(process.cwd(), ".local-storage")
const STORAGE_PATH = join(STORAGE_DIR, "maintenance-auto-clean.json")

const DEFAULT_CONFIG: AutoCleanConfig = {
  enabled: false,
  daysThreshold: 7,
  cleanHour: 0,
  cleanMinute: 0,
}

function ensureStorageDir(): void {
  if (!existsSync(STORAGE_DIR)) {
    try {
      mkdirSync(STORAGE_DIR, { recursive: true })
    } catch {
      // if mkdir fails, write will fail gracefully
    }
  }
}

function loadConfig(): AutoCleanConfig {
  try {
    if (existsSync(STORAGE_PATH)) {
      const data = readFileSync(STORAGE_PATH, "utf-8")
      const parsed = JSON.parse(data)
      return { ...DEFAULT_CONFIG, ...parsed }
    }
  } catch {
    // File doesn't exist or is corrupted → return defaults
  }
  return { ...DEFAULT_CONFIG }
}

function saveConfig(config: AutoCleanConfig): void {
  ensureStorageDir()
  writeFileSync(STORAGE_PATH, JSON.stringify(config, null, 2), "utf-8")
}

// ─── GET: Read current auto-clean status ────────────────────────────────────

export async function GET(
  _req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const config = loadConfig()
    res.json({
      enabled: config.enabled,
      daysThreshold: config.daysThreshold,
      cleanHour: config.cleanHour,
      cleanMinute: config.cleanMinute,
      lastRun: config.lastRun,
      nextRun: config.nextRun,
    })
  } catch (error: any) {
    console.error("[AUTO-CLEAN-GET] Error:", error)
    res.status(500).json({
      error: "خطا در دریافت وضعیت پاک‌سازی خودکار",
    })
  }
}

// ─── POST: Toggle auto-clean status ─────────────────────────────────────────

export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
): Promise<void> {
  try {
    const body = (req.body || {}) as Record<string, unknown>
    const config = loadConfig()

    if (typeof body.enabled === "boolean") {
      config.enabled = body.enabled
    }

    if (typeof body.daysThreshold === "number") {
      config.daysThreshold = Math.max(0, body.daysThreshold)
    }

    if (typeof body.cleanHour === "number") {
      config.cleanHour = Math.min(23, Math.max(0, body.cleanHour))
    }

    if (typeof body.cleanMinute === "number") {
      config.cleanMinute = Math.min(59, Math.max(0, body.cleanMinute))
    }

    // Calculate next run time — convert Iran time (UTC+3:30) to UTC for the cron
    if (config.enabled) {
      const now = new Date()
      const next = new Date(now)
      next.setDate(next.getDate() + 1)
      // Set time in Iran timezone: convert to UTC by subtracting 3:30
      // Iran = UTC + 3:30, so UTC hour = Iran hour - 3 (with minute adjustment)
      const iranOffset = 210 // 3.5 hours = 210 minutes
      let utcMinutes = config.cleanHour * 60 + config.cleanMinute - iranOffset
      if (utcMinutes < 0) utcMinutes += 1440
      if (utcMinutes >= 1440) utcMinutes -= 1440
      const utcHour = Math.floor(utcMinutes / 60)
      const utcMin = utcMinutes % 60
      next.setUTCHours(utcHour, utcMin, 0, 0)
      config.nextRun = next.toISOString()
    } else {
      config.nextRun = undefined
    }

    saveConfig(config)

    res.json({
      success: true,
      enabled: config.enabled,
      daysThreshold: config.daysThreshold,
      cleanHour: config.cleanHour,
      cleanMinute: config.cleanMinute,
      lastRun: config.lastRun,
      nextRun: config.nextRun,
    })
  } catch (error: any) {
    console.error("[AUTO-CLEAN-POST] Error:", error)
    res.status(500).json({
      success: false,
      error: error?.message || "خطا در تغییر وضعیت پاک‌سازی خودکار",
    })
  }
}