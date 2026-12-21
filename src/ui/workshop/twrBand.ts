export type TwrBand = { label: string; className: string }

/** Colour band for a thrust-to-weight ratio, as in the build guide. */
export function twrBand(twr: number): TwrBand {
  if (twr < 1) return { label: "Won't fly", className: 'band-red' }
  if (twr < 1.6) return { label: 'Dangerous', className: 'band-orange' }
  if (twr < 2) return { label: 'Sluggish', className: 'band-yellow' }
  return { label: 'Good', className: 'band-green' }
}
