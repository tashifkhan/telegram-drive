export const SKINS = [
  { id: "taf", label: "taf.sh" },
  { id: "zine", label: "Dump" },
  { id: "sleeck", label: "sleeck" },
  { id: "bubblegum", label: "Bubblegum" },
  { id: "simple", label: "Simple" },
  { id: "sketch", label: "Sketch" },
  { id: "material", label: "Material" },
] as const

export const MODES = ["light", "dark", "system"] as const
export type SkinId = (typeof SKINS)[number]["id"]
export type Mode = (typeof MODES)[number]

const SKIN_KEY = "tgdrive-skin"
const MODE_KEY = "tgdrive-theme"
const DEFAULT_SKIN: SkinId = "taf"

export function readSkin(): SkinId {
  try {
    const saved = localStorage.getItem(SKIN_KEY)
    if (SKINS.some((skin) => skin.id === saved)) return saved as SkinId
  } catch { /* storage can be blocked */ }
  return DEFAULT_SKIN
}

export function readMode(): Mode {
  try {
    const saved = localStorage.getItem(MODE_KEY)
    if (saved === "light" || saved === "dark" || saved === "system") return saved
  } catch { /* storage can be blocked */ }
  return "system"
}

export function applyAppearance(skin: SkinId, mode: Mode, persist = true) {
  const root = document.documentElement
  const resolved = mode === "system"
    ? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")
    : mode
  root.dataset.skin = skin
  root.dataset.theme = resolved
  root.dataset.themePref = mode
  if (!persist) return
  try {
    localStorage.setItem(SKIN_KEY, skin)
    localStorage.setItem(MODE_KEY, mode)
  } catch { /* optional */ }
}

export const BOOT = `(function(){try{var s=localStorage.getItem("tgdrive-skin")||"taf";var m=localStorage.getItem("tgdrive-theme")||"system";var skins=["taf","zine","sleeck","bubblegum","simple","sketch","material"];if(skins.indexOf(s)<0)s="taf";if(m!=="light"&&m!=="dark")m="system";var r=m==="system"?(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light"):m;var h=document.documentElement;h.dataset.skin=s;h.dataset.theme=r;h.dataset.themePref=m;}catch(e){document.documentElement.dataset.skin="taf";}})();`
