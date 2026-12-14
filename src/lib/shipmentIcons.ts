/**
 * Mode icons of the shipment status page (/t/). That page is put together as a string inside a Pages Function,
 * without React, so the icon components of icons.ts cannot be used there; the three marks live here instead.
 */
const ICON_PATHS = {
  air: 'M12 2.5 13.4 9.5 21 13.5V15.5L13.4 13.5 13 19 15.3 20.7V22L12 21 8.7 22V20.7L11 19 10.6 13.5 3 15.5V13.5L10.6 9.5Z',
  sea: 'M3 15.5H21L18.6 20.5H5.4ZM6.5 15.5V11.5H17.5V15.5M9.5 11.5V7.5H14.5V11.5M12 7.5V4',
  parcel: 'M4 8 12 4 20 8V16L12 20 4 16ZM4 8 12 12 20 8M12 12V20',
} as const;

/** The icon for how a shipment travels: plane, ship, or a parcel when the mode says neither. */
export function modeIcon(mode: string | undefined, size = 20): string {
  const m = (mode ?? '').toLowerCase();
  const kind = /\bair\b|flight/.test(m) ? 'air' : /\bsea\b|ocean|ship/.test(m) ? 'sea' : 'parcel';
  return `<svg class="shrink-0" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="${ICON_PATHS[kind]}"/></svg>`;
}
