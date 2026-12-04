import { throttle } from "lib/throttle"
import { useEffect, useState } from "react"

/**
 * Get real view height
 */
export function useViewHeight() {
  const [viewHeight, setviewHeight] = useState(globalThis.innerHeight)

  // subscribe scroll to get view height
  // for safari compability
  useEffect(() => {
    const setvhOnResize = () => {
      setviewHeight(globalThis.innerHeight)
    }
    globalThis.addEventListener("resize", setvhOnResize)
    return () => {
      globalThis.removeEventListener("resize", setvhOnResize)
    }
  }, [])

  return viewHeight
}

/**
 * Get real view width
 */
export function useViewWidth() {
  const [viewWidth, setviewWidth] = useState(globalThis.innerWidth)

  // subscribe scroll to get view height
  // for safari compability
  useEffect(() => {
    const setvhOnResize = () => {
      setviewWidth(globalThis.innerWidth)
    }
    globalThis.addEventListener("resize", setvhOnResize)
    return () => {
      globalThis.removeEventListener("resize", setvhOnResize)
    }
  }, [])

  return viewWidth
}
