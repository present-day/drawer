import { useEffect, useLayoutEffect } from 'react'

/** React 18 warns about `useLayoutEffect` in every server render. */
export const useIsoLayoutEffect =
  typeof window === 'undefined' ? useEffect : useLayoutEffect
