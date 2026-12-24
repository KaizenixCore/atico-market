import { getBaseURL } from "@lib/util/env"
import { Metadata } from "next"
import "styles/globals.css"
import { LoginModalProvider } from "@lib/context/login-modal-context"
import { getSiteSettings } from "@lib/data/site-settings"
import { resolveMediaUrl } from "@lib/public-urls"
import RouteProgressBar from "@modules/common/components/route-progress-bar"

export async function generateMetadata(): Promise<Metadata> {
  const settings = await getSiteSettings()

  return {
    metadataBase: new URL(getBaseURL()),
    title: settings?.site_title || "آتیکو مارکت",
    description: settings?.site_tagline || "آتیکو مارکت | خریدی آسان و مطمئن",
    icons: settings?.favicon_url
      ? [{ rel: "icon", url: resolveMediaUrl(settings.favicon_url) }]
      : undefined,
  }
}

export default function RootLayout(props: { children: React.ReactNode }) {
  return (
    <html lang="en" data-mode="light">
      <body>
        {/* G54-C — preload ONLY the single above-the-fold webfont. After the
            font diet there is exactly one Vazirmatn file (the variable face used
            by every weight), so one hint covers the header/hero text and nothing
            else is preloaded. crossOrigin is required for font preloads even
            same-origin (otherwise the file is fetched twice). */}
        <link
          rel="preload"
          href="/fonts/vazirmatn/Vazirmatn-Variable.woff2"
          as="font"
          type="font/woff2"
          crossOrigin="anonymous"
        />
        {/* G54-C — route transition indicator: appears only on client-side route
            changes (pushState/popstate), never on the initial load. */}
        <RouteProgressBar />
        <LoginModalProvider>
          <main className="relative bg-[#f8f5ef]">{props.children}</main>
        </LoginModalProvider>
      </body>
    </html>
  )
}