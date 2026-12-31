// `@present-day/drawer/back`. The only entry that imports
// `@present-day/back-stack`, so apps that don't use it never need the package.
import { useBackClose } from '@present-day/back-stack'
import {
  createElement,
  forwardRef,
  type MutableRefObject,
  useRef,
  useState,
} from 'react'
import { useIsoLayoutEffect } from './components/useIsoLayoutEffect'
import { Drawer as BaseDrawer } from './scroll'
import type { DrawerProps, DrawerRef } from './types'

export interface BackDrawerProps extends DrawerProps {
  /**
   * Back (the browser's Back, Android's back, Safari's edge swipe) closes the
   * drawer before it navigates the page, through a history entry kept while
   * the drawer is open. Defaults to true. False leaves history alone. While
   * `dismissible` is false, Back keeps the drawer open.
   */
  backClose?: boolean
  /**
   * Set `current` to true just before a close that navigates: the drawer then
   * leaves its history entry in place instead of stepping back off it, a step
   * that would undo the navigation.
   */
  suppressHistoryBackRef?: MutableRefObject<boolean>
}

// `createElement`, not JSX: tsup.config.ts links the stylesheet from chunks
// that render, and an entry that renders would need listing in `sideEffects`.
const BackDrawer = forwardRef<DrawerRef, BackDrawerProps>(function BackDrawer(
  {
    backClose = true,
    suppressHistoryBackRef,
    open: controlledOpen,
    defaultOpen = false,
    onOpenChange,
    ...props
  },
  ref,
) {
  const [ownOpen, setOwnOpen] = useState(defaultOpen)
  const open = controlledOpen ?? ownOpen
  const change = (next: boolean) => {
    if (controlledOpen === undefined) setOwnOpen(next)
    onOpenChange?.(next)
  }

  const dismissible = props.dismissible ?? true
  const dismissibleRef = useRef(dismissible)
  // In an effect, so a render React throws away can't change what Back does.
  useIsoLayoutEffect(() => {
    dismissibleRef.current = dismissible
  }, [dismissible])
  useBackClose({
    open,
    enabled: backClose,
    onClose: () => change(false),
    isDirty: () => !dismissibleRef.current,
    suppressHistoryBackRef,
  })

  return createElement(BaseDrawer, {
    ...props,
    ref,
    open,
    onOpenChange: change,
  })
})

/**
 * `Drawer` from `@present-day/drawer`, closed by Back. Needs
 * `@present-day/back-stack` installed, one copy per app.
 */
export const Drawer = Object.assign(BackDrawer, {
  Content: BaseDrawer.Content,
  Scrollable: BaseDrawer.Scrollable,
  Handle: BaseDrawer.Handle,
  Trigger: BaseDrawer.Trigger,
  Close: BaseDrawer.Close,
  /** @deprecated Renders nothing; the backdrop is built in. */
  Overlay: BaseDrawer.Overlay,
})
