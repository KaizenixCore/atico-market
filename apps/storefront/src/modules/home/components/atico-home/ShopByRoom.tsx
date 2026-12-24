import Link from "next/link";
import Image from "next/image";
import { shopByRoom } from "@modules/home/data/atico-home-data";
import { getHomeShopByRoom, type CmsShopByRoomItem } from "@lib/data/content";

/** Display shape = the static array shape (image is a path string). */
interface RoomDisplay {
  id: string
  name: string
  icon: string
  image: string
  href: string
}

/** F4 — CMS → display. On empty/invalid CMS, fall back to the exact static array (R2). */
function toDisplay(items: CmsShopByRoomItem[], fallback: typeof shopByRoom): RoomDisplay[] {
  if (items.length === 0) return fallback
  const mapped = items
    .map((it) => ({
      id: it.id,
      name: it.name,
      icon: it.icon || "",
      image: it.image?.url || "",
      href: it.href,
    }))
    .filter((r) => r.id && r.href)
  return mapped.length > 0 ? mapped : fallback
}

// SVG icons for rooms
const roomIcons: Record<string, React.ReactNode> = {
  kitchen: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
      <path d="M9 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2h-4M9 3a1 1 0 011-1h4a1 1 0 011 1v3a1 1 0 01-1 1H10a1 1 0 01-1-1V3z"/>
      <circle cx="12" cy="14" r="3"/>
    </svg>
  ),
  living: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
      <path d="M4 12V8a2 2 0 012-2h12a2 2 0 012 2v4"/>
      <path d="M2 12h2v4h16v-4h2"/>
      <path d="M6 16v2M18 16v2"/>
    </svg>
  ),
  bedroom: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
      <path d="M3 11V7a1 1 0 011-1h16a1 1 0 011 1v4"/>
      <path d="M2 11h20v7H2z"/>
      <path d="M6 11V9a1 1 0 011-1h4a1 1 0 011 1v2M12 11V9a1 1 0 011-1h4a1 1 0 011 1v2"/>
      <path d="M5 18v2M19 18v2"/>
    </svg>
  ),
  laundry: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
      <rect x="3" y="3" width="18" height="18" rx="2"/>
      <circle cx="12" cy="13" r="4"/>
      <path d="M7 7h.01M10 7h.01"/>
    </svg>
  ),
  smarthome: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} className="w-7 h-7">
      <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
      <path d="M9 22V12h6v10"/>
      <path d="M12 7v.01"/>
    </svg>
  ),
};

export default async function ShopByRoom() {
  const cms = await getHomeShopByRoom();
  const rooms = toDisplay(cms.items, shopByRoom);
  // CM3-3.5 — heading comes from CMS settings.title (admin-editable); empty/
  // missing falls back to the current static text. Markup/className untouched.
  const sectionTitle = cms.settings.title?.trim() ? cms.settings.title : "خرید بر اساس فضای خانه";

  return (
    <section className="mx-auto content-container my-3 px-4 lg:px-0">
      {/* Section Title */}
      <div className="px-0 lg:px-6 py-3 mb-3">
        <h2 className="text-lg font-bold text-[#1a2744]">{sectionTitle}</h2>
      </div>

      {/* Desktop: 5 columns */}
      <div className="hidden lg:grid grid-cols-5 gap-3">
        {rooms.map((room) => (
          <Link
            key={room.id}
            href={room.href}
            className="relative rounded-xl overflow-hidden h-[160px] group"
          >
            <Image
              src={room.image}
              alt={room.name}
              fill
              className="object-cover group-hover:scale-105 transition-transform duration-300"
              sizes="(max-width: 1440px) 20vw, 280px"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
            <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
              <div className="mb-2 opacity-90">
                {roomIcons[room.id] || <span className="text-3xl">{room.icon}</span>}
              </div>
              <span className="font-semibold text-sm">{room.name}</span>
            </div>
          </Link>
        ))}
      </div>

      {/* Mobile: 3-top + 2-bottom */}
      <div className="lg:hidden space-y-3">
        <div className="grid grid-cols-3 gap-3">
          {rooms.slice(0, 3).map((room) => (
            <Link
              key={room.id}
              href={room.href}
              className="relative rounded-xl overflow-hidden h-[110px] group"
            >
              <Image
                src={room.image}
                alt={room.name}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 33vw, 200px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <div className="mb-1 opacity-90 scale-75">
                  {roomIcons[room.id] || <span className="text-2xl">{room.icon}</span>}
                </div>
                <span className="font-semibold text-xs">{room.name}</span>
              </div>
            </Link>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          {rooms.slice(3).map((room) => (
            <Link
              key={room.id}
              href={room.href}
              className="relative rounded-xl overflow-hidden h-[120px] group"
            >
              <Image
                src={room.image}
                alt={room.name}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 50vw, 200px"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/30 to-transparent" />
              <div className="absolute inset-0 flex flex-col items-center justify-center text-white">
                <div className="mb-1 opacity-90 scale-75">
                  {roomIcons[room.id] || <span className="text-2xl">{room.icon}</span>}
                </div>
                <span className="font-semibold text-xs">{room.name}</span>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}
