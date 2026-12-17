import { type ClassValue, clsx } from 'clsx'

let twMerge: ((input: string) => string) | undefined
let twMergeInitPromise: Promise<void> | undefined

/**
 * Eagerly resolve `tailwind-merge` (an optional peer dep) at module load time.
 * Safe to call many times — the import is shared. Once it resolves, `cn()`
 * calls dedupe Tailwind classes; until then they fall back to plain `clsx`.
 */
function ensureTwMergeInit(): Promise<void> {
  twMergeInitPromise ??= loadTwMerge()
  return twMergeInitPromise
}

// Webpack and Turbopack let an uninstalled package through only when its import
// sits inside `try`; with `.catch()` the app's build fails.
async function loadTwMerge(): Promise<void> {
  try {
    const module = await import('tailwind-merge')
    twMerge = module?.twMerge ?? module?.default?.twMerge
  } catch {
    twMerge = undefined
  }
}

// Kick off the import at module load time so tailwind-merge is ready before
// the first render. By the time a user can physically open the drawer, the
// async import (a few ms at most) will have resolved.
void ensureTwMergeInit()

/**
 * Opt-in: pre-warm tailwind-merge so the very first render can dedupe classes
 * synchronously. Optional — `cn()` works without it (the import kicks off
 * eagerly at module load; renders before it resolves use the clsx-only fallback).
 */
export async function initTailwindMerge(): Promise<void> {
  await ensureTwMergeInit()
}

export function cn(...inputs: ClassValue[]) {
  const classes = clsx(inputs)
  return twMerge ? twMerge(classes) : classes
}

/**
 * Manages body overflow locking for nested dialogs and drawers.
 * Uses a counter to track how many modals are open, ensuring
 * overflow is only restored when all modals are closed.
 */

let lockCount = 0
let originalOverflow: string | null = null

/**
 * Lock body overflow. Increments the lock count.
 * Sets overflow to 'hidden' on first lock.
 */
export function lockBody(): void {
  lockCount++

  if (lockCount === 1) {
    // First lock - store original value and set to hidden
    originalOverflow = window.getComputedStyle(document.body).overflow
    document.body.style.overflow = 'hidden'
  }
}

/**
 * Unlock body overflow. Decrements the lock count.
 * Restores original overflow only when count reaches 0.
 */
export function unlockBody(): void {
  lockCount--

  if (lockCount < 0) {
    // Safety check - shouldn't happen, but reset if it does
    lockCount = 0
  }

  if (lockCount === 0 && originalOverflow !== null) {
    // Last unlock - restore original value
    document.body.style.overflow = originalOverflow
    originalOverflow = null
  }
}

/**
 * Get the current lock count (useful for debugging)
 */
export function getLockCount(): number {
  return lockCount
}

/**
 * Force unlock (emergency reset - use with caution)
 */
export function forceUnlock(): void {
  lockCount = 0
  if (originalOverflow !== null) {
    document.body.style.overflow = originalOverflow
    originalOverflow = null
  }
}

const TEXT_INPUT_TYPES = new Set([
  'text',
  'search',
  'tel',
  'url',
  'password',
  'email',
  'number',
])

/** Fields and every editing host, including `plaintext-only`. */
export const EDITABLE_SELECTOR =
  'input, textarea, [contenteditable="true" i], [contenteditable=""], [contenteditable="plaintext-only" i]'

/** Whether Escape on this target should clear a field rather than close the drawer. */
export function editableTargetHasContent(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false
  const editable = target.closest(EDITABLE_SELECTOR)
  if (!editable) return false
  // A non-editable island (a chip or button) inside an editor isn't text.
  const island = target.closest('[contenteditable="false" i]')
  if (island && island !== editable && editable.contains(island)) return false
  if (editable instanceof HTMLInputElement) {
    // Only text-entry inputs participate in Escape-to-clear; checkboxes,
    // radios, buttons, etc. carry a `value` but hold no user-typed text.
    return TEXT_INPUT_TYPES.has(editable.type) && editable.value.length > 0
  }
  if (editable instanceof HTMLTextAreaElement) {
    return editable.value.length > 0
  }
  return (editable.textContent ?? '').trim().length > 0
}
