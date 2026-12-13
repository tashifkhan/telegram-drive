import { WebHaptics } from "web-haptics"

const KEY = "tgdrive-haptics"
const patterns = {
  selection: [{ duration: 4, intensity: 1 }],
  light: [{ duration: 6, intensity: 1 }],
  success: [{ duration: 8, intensity: 1 }],
  error: [{ duration: 10, intensity: 1 }],
} as const

type Kind = keyof typeof patterns
let engine: WebHaptics | undefined
let last = -Infinity

export function hapticsEnabled() {
  if (typeof window === "undefined") return false
  try {
    const saved = localStorage.getItem(KEY)
    if (saved !== null) return saved === "true"
  } catch { /* use the motion preference */ }
  return !matchMedia("(prefers-reduced-motion: reduce)").matches
}

export function setHapticsEnabled(enabled: boolean) {
  try { localStorage.setItem(KEY, String(enabled)) } catch { /* optional */ }
  if (!enabled) engine?.cancel()
  window.dispatchEvent(new Event("haptics-preference-change"))
}

export function trigger(kind: Kind = "light") {
  if (typeof document === "undefined" || document.hidden || !hapticsEnabled()) return
  const now = performance.now()
  if (now - last < 100) return
  last = now
  try {
    engine ??= new WebHaptics({ debug: false, showSwitch: false })
    void engine.trigger([...patterns[kind]]).catch(() => {})
  } catch { /* a buzz must not break the click */ }
}

export function installHaptics() {
  if (typeof document === "undefined") return
  const sync = () => {
    document.querySelectorAll<HTMLElement>("[data-haptics-toggle]").forEach((node) => {
      node.setAttribute("aria-checked", String(hapticsEnabled()))
    })
  }
  document.addEventListener("click", (event) => {
    const toggle = event.target instanceof Element ? event.target.closest("[data-haptics-toggle]") : null
    if (toggle) {
      const next = !hapticsEnabled()
      setHapticsEnabled(next)
      if (next) trigger("selection")
      return
    }
    if (!event.isTrusted || !(event.target instanceof Element)) return
    const control = event.target.closest("a, button, [role='switch']")
    if (!control || control.closest("[disabled], [data-haptic='off']")) return
    trigger("light")
  }, true)
  document.addEventListener("change", (event) => {
    if (event.target instanceof HTMLElement && event.target.matches("select, input")) trigger("selection")
  })
  window.addEventListener("haptics-preference-change", sync)
  sync()
}
