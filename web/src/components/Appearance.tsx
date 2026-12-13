import { useEffect, useState } from "react"
import { MonitorIcon, MoonIcon, PaletteIcon, SunIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { MODES, SKINS, applyAppearance, readMode, readSkin, type Mode, type SkinId } from "#/lib/theme"
import { hapticsEnabled, setHapticsEnabled, trigger } from "#/lib/haptics"

export const MODE_ICON = { light: SunIcon, dark: MoonIcon, system: MonitorIcon } as const

export function useAppearance() {
  const [skin, setSkinState] = useState<SkinId>("taf")
  const [mode, setModeState] = useState<Mode>("system")
  const [haptics, setHapticsState] = useState(false)

  useEffect(() => {
    setSkinState(readSkin())
    setModeState(readMode())
    setHapticsState(hapticsEnabled())
    const media = matchMedia("(prefers-color-scheme: dark)")
    const onScheme = () => { if (readMode() === "system") applyAppearance(readSkin(), "system", false) }
    const onHaptics = () => setHapticsState(hapticsEnabled())
    const onAppearance = () => { setSkinState(readSkin()); setModeState(readMode()) }
    media.addEventListener("change", onScheme)
    window.addEventListener("haptics-preference-change", onHaptics)
    window.addEventListener("appearance-change", onAppearance)
    return () => {
      media.removeEventListener("change", onScheme)
      window.removeEventListener("haptics-preference-change", onHaptics)
      window.removeEventListener("appearance-change", onAppearance)
    }
  }, [])

  return {
    skin,
    mode,
    haptics,
    setSkin(next: SkinId) {
      applyAppearance(next, readMode())
      window.dispatchEvent(new Event("appearance-change"))
      trigger("selection")
    },
    setMode(next: Mode) {
      applyAppearance(readSkin(), next)
      window.dispatchEvent(new Event("appearance-change"))
      trigger("selection")
    },
    setHaptics(next: boolean) {
      setHapticsEnabled(next)
      if (next) trigger("selection")
    },
  }
}

export function Swatch({ id }: { id: SkinId }) {
  return (
    <span data-preview={id} className="swatch inline-flex size-6 shrink-0 flex-col items-center justify-center rounded-md border text-[10px] leading-none">
      Aa
      <i className="mt-0.5 block h-0.5 w-3" />
    </span>
  )
}

export function AppearanceMenu() {
  const { skin, mode, haptics, setSkin, setMode, setHaptics } = useAppearance()
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger render={<DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" aria-label="Appearance" data-haptic="off" />} />}>
          <PaletteIcon />
        </TooltipTrigger>
        <TooltipContent>Appearance</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Mode</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={mode} onValueChange={(value) => setMode(value as Mode)}>
            {MODES.map((item) => {
              const Icon = MODE_ICON[item]
              return (
                <DropdownMenuRadioItem key={item} value={item} closeOnClick={false} data-haptic="off">
                  <Icon />
                  <span className="capitalize">{item}</span>
                </DropdownMenuRadioItem>
              )
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={skin} onValueChange={(value) => setSkin(value as SkinId)}>
            {SKINS.map((item) => (
              <DropdownMenuRadioItem key={item.id} value={item.id} closeOnClick={false} data-haptic="off">
                <Swatch id={item.id} />
                {item.label}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuCheckboxItem checked={haptics} onCheckedChange={setHaptics} closeOnClick={false} data-haptic="off">
            Haptic feedback
          </DropdownMenuCheckboxItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
