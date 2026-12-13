import { createFileRoute, useNavigate } from "@tanstack/react-router"
import { CloudIcon, LogOutIcon, RadioTowerIcon, SlidersHorizontalIcon, UsersIcon } from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Separator } from "@/components/ui/separator"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { AccessCard, AdminGate, ImportCard, QueueCard, TelegramCard, useAdmin } from "#/components/AdminSettings"
import { AppShell } from "#/components/AppShell"
import { MODE_ICON, Swatch, useAppearance } from "#/components/Appearance"
import { formatBytes } from "#/lib/api"
import { useDrive } from "#/lib/drive"
import { MODES, SKINS, type Mode, type SkinId } from "#/lib/theme"

const TABS = ["general", "storage", "import", "access"] as const
type Tab = (typeof TABS)[number]

export const Route = createFileRoute("/settings")({
  validateSearch: (search: Record<string, unknown>): { tab?: Tab } => ({
    tab: TABS.find((tab) => tab === search.tab && tab !== "general"),
  }),
  component: Settings,
})

function Settings() {
  const { user } = useDrive()
  const isAdmin = user?.role === "admin"
  const admin = useAdmin(isAdmin)
  const { tab = "general" } = Route.useSearch()
  const navigate = useNavigate()
  const active = isAdmin ? tab : "general"

  return (
    <AppShell>
      <div className="mx-2 mb-2 flex-1 overflow-y-auto rounded-2xl bg-card sm:mr-4 sm:ml-0">
        <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 px-4 py-6 sm:px-6">
          <h1 className="text-2xl font-normal">Settings</h1>
          {isAdmin ? (
            <Tabs
              value={active}
              onValueChange={(value) => void navigate({ to: "/settings", search: value === "general" ? {} : { tab: value as Tab }, replace: true })}
              className="gap-6"
            >
              <TabsList className="w-full sm:w-fit">
                <TabsTrigger value="general"><SlidersHorizontalIcon />General</TabsTrigger>
                <TabsTrigger value="storage"><CloudIcon />Storage</TabsTrigger>
                <TabsTrigger value="import"><RadioTowerIcon />Import</TabsTrigger>
                <TabsTrigger value="access"><UsersIcon />Access</TabsTrigger>
              </TabsList>
              <TabsContent value="general" className="flex flex-col gap-6"><General /></TabsContent>
              <TabsContent value="storage" className="flex flex-col gap-6">
                <AdminGate admin={admin}>
                  {(state) => (
                    <>
                      <TelegramCard admin={admin} state={state} />
                      <QueueCard admin={admin} state={state} />
                    </>
                  )}
                </AdminGate>
              </TabsContent>
              <TabsContent value="import" className="flex flex-col gap-6">
                <AdminGate admin={admin}>{(state) => <ImportCard admin={admin} state={state} />}</AdminGate>
              </TabsContent>
              <TabsContent value="access" className="flex flex-col gap-6">
                <AdminGate admin={admin}>{(state) => <AccessCard admin={admin} state={state} />}</AdminGate>
              </TabsContent>
            </Tabs>
          ) : (
            <General />
          )}
        </div>
      </div>
    </AppShell>
  )
}

function General() {
  const { user, stats, health, signOut } = useDrive()
  const appearance = useAppearance()
  const initials = (user?.fullName || user?.email || "?").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()

  const machine = [
    { label: "API", value: health?.status === "ok" ? "Reachable" : "Not reachable", ok: health?.status === "ok" },
    { label: "Where bytes go", value: health?.telegramConfigured ? `Telegram, ${health.botCount} ${health.botCount === 1 ? "bot" : "bots"}` : "Local disk", ok: true },
    { label: "Daily channel import", value: health?.importScheduled ? "Scheduled" : "Off", ok: Boolean(health?.importScheduled) },
    { label: "Indexed", value: stats ? `${stats.totalFiles} files, ${formatBytes(stats.totalBytes)}` : "…", ok: true },
    { label: "Folders", value: stats ? String(stats.folderCount) : "…", ok: true },
    { label: "Unsorted", value: stats ? String(stats.orphanCount) : "…", ok: true },
  ]

  return (
    <>
          <Card>
            <CardHeader>
              <div className="flex min-w-0 items-center gap-4">
                <Avatar className="size-12">
                  <AvatarFallback className="bg-primary text-lg text-primary-foreground">{initials}</AvatarFallback>
                </Avatar>
                <div className="flex min-w-0 flex-col gap-1">
                  <CardTitle className="truncate">{user?.fullName}</CardTitle>
                  <CardDescription className="truncate">{user?.email}</CardDescription>
                </div>
              </div>
              <CardAction className="self-center">
                <Button variant="outline" onClick={signOut}>
                  <LogOutIcon data-icon="inline-start" />
                  Sign out
                </Button>
              </CardAction>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Appearance</CardTitle>
              <CardDescription>taf.sh is the default. The choice stays in this browser.</CardDescription>
            </CardHeader>
            <CardContent>
              <FieldGroup>
                <Field>
                  <FieldLabel>Mode</FieldLabel>
                  <ToggleGroup
                    variant="outline"
                    value={[appearance.mode]}
                    onValueChange={(value: string[]) => { if (value[0]) appearance.setMode(value[0] as Mode) }}
                    aria-label="Mode"
                  >
                    {MODES.map((mode) => {
                      const Icon = MODE_ICON[mode]
                      return (
                        <ToggleGroupItem key={mode} value={mode} className="capitalize" data-haptic="off">
                          <Icon />
                          {mode}
                        </ToggleGroupItem>
                      )
                    })}
                  </ToggleGroup>
                </Field>
                <Field>
                  <FieldLabel>Theme</FieldLabel>
                  <ToggleGroup
                    variant="outline"
                    value={[appearance.skin]}
                    onValueChange={(value: string[]) => { if (value[0]) appearance.setSkin(value[0] as SkinId) }}
                    className="grid grid-cols-2 sm:grid-cols-4"
                    aria-label="Theme"
                  >
                    {SKINS.map((skin) => (
                      <ToggleGroupItem key={skin.id} value={skin.id} className="h-11 justify-start gap-2.5 px-3" data-haptic="off">
                        <Swatch id={skin.id} />
                        {skin.label}
                      </ToggleGroupItem>
                    ))}
                  </ToggleGroup>
                </Field>
                <Separator />
                <Field orientation="horizontal">
                  <FieldContent>
                    <FieldTitle>Haptic feedback</FieldTitle>
                    <FieldDescription>A short buzz on taps, on phones that support it.</FieldDescription>
                  </FieldContent>
                  <Switch checked={appearance.haptics} onCheckedChange={appearance.setHaptics} aria-label="Haptic feedback" data-haptic="off" />
                </Field>
              </FieldGroup>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>This machine</CardTitle>
              <CardDescription>What the API reports right now.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col divide-y">
                {machine.map((row) => (
                  <div key={row.label} className="flex items-center justify-between gap-4 py-2.5 text-sm">
                    <dt className="text-muted-foreground">{row.label}</dt>
                    <dd>{row.ok ? row.value : <Badge variant="secondary">{row.value}</Badge>}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
    </>
  )
}
