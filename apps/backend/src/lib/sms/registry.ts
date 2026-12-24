// ─── G50 — رجیستری providerها ────────────────────────────────────────────────

import { IppanelProvider } from "./providers/ippanel";
import { MelipayamakProvider } from "./providers/melipayamak";
import { loadSmsSettings, type SmsSettingsRaw } from "./settings";
import type { SmsProvider, SmsProviderName } from "./types";

export const SMS_PROVIDER_NAMES: SmsProviderName[] = ["ippanel", "melipayamak"];

export function getProvider(name: SmsProviderName, settings?: SmsSettingsRaw | null): SmsProvider {
  if (name === "melipayamak") {
    // S3: پنل > env — مقدارهای ذخیره‌شده در تنظیمات به provider داده می‌شوند و
    // provider خودش برای فیلدهای خالی به env برمی‌گردد.
    const s = settings ?? loadSmsSettings();
    const p = s?.providers?.melipayamak || {};
    return new MelipayamakProvider({
      username: p.username,
      password: p.password,
      from: p.from,
    });
  }
  const s = settings ?? loadSmsSettings();
  const p = s?.providers?.ippanel || {};
  return new IppanelProvider({
    apiKey: p.apiKey,
    senderNumber: p.senderNumber,
    baseUrl: p.baseUrl,
  });
}
