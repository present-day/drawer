const STYLE_ID = 'present-day-drawer-layer'

/**
 * Names the package's cascade layer at the very start of the document, which
 * makes it the earliest layer: the handle bar's defaults then lose to any
 * style of the app's, layered (Tailwind v4's `@layer utilities`) or not,
 * wherever a bundler put the package's stylesheet.
 */
export function declareLayerFirst(): void {
  if (typeof document === 'undefined') return
  if (document.getElementById(STYLE_ID)) return
  const style = document.createElement('style')
  style.id = STYLE_ID
  style.textContent = '@layer present-day-drawer;'
  document.head.prepend(style)
}
