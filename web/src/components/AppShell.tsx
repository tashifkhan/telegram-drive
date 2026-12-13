import { createContext, useContext, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react"
import { Link, useNavigate, useRouterState, useSearch } from "@tanstack/react-router"
import {
  CheckCircle2Icon,
  ChevronDownIcon,
  CirclePlayIcon,
  ClockIcon,
  CloudIcon,
  FolderIcon,
  FolderPlusIcon,
  HardDriveIcon,
  InboxIcon,
  LogOutIcon,
  PlusIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  UploadIcon,
  XCircleIcon,
  XIcon,
} from "lucide-react"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Kbd } from "@/components/ui/kbd"
import { Progress } from "@/components/ui/progress"
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { AppearanceMenu } from "#/components/Appearance"
import { Logo } from "#/components/AuthScreen"
import { formatBytes } from "#/lib/api"
import { useDrive } from "#/lib/drive"

export type DriveView = "drive" | "recent" | "media" | "unsorted"

interface ShellActions {
  newFolder: (parentId: string | null) => void
  pickFiles: (folderId: string | null) => void
}

const ShellContext = createContext<ShellActions | null>(null)

export function useShell() {
  const value = useContext(ShellContext)
  if (!value) throw new Error("useShell needs AppShell")
  return value
}

function useCurrentFolder() {
  const search = useSearch({ strict: false }) as { folder?: string; view?: DriveView }
  return (search.view ?? "drive") === "drive" ? search.folder ?? null : null
}

export function AppShell({ children }: { children: ReactNode }) {
  const { upload } = useDrive()
  const [folderDialog, setFolderDialog] = useState<{ parentId: string | null } | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const uploadTarget = useRef<string | null>(null)

  const actions: ShellActions = {
    newFolder: (parentId) => setFolderDialog({ parentId }),
    pickFiles: (folderId) => {
      uploadTarget.current = folderId
      fileInput.current?.click()
    },
  }

  return (
    <ShellContext.Provider value={actions}>
      <SidebarProvider>
        <AppSidebar />
        <SidebarInset className="min-w-0">
          <TopBar />
          {children}
        </SidebarInset>
      </SidebarProvider>
      <input
        ref={fileInput}
        type="file"
        multiple
        hidden
        onChange={(event) => {
          const list = Array.from(event.target.files ?? [])
          event.target.value = ""
          void upload(list, uploadTarget.current)
        }}
      />
      <NewFolderDialog state={folderDialog} onClose={() => setFolderDialog(null)} />
      <UploadPanel />
    </ShellContext.Provider>
  )
}

function AppSidebar() {
  const { folders, stats, health, user } = useDrive()
  const shell = useShell()
  const folderId = useCurrentFolder()
  const search = useSearch({ strict: false }) as { view?: DriveView; folder?: string; q?: string }
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const onDrive = pathname === "/" && !search.q
  const view = search.view ?? "drive"
  const rootFolders = folders.filter((folder) => folder.parentId === null)

  const nav = [
    { view: "drive", label: "My Drive", icon: HardDriveIcon },
    { view: "recent", label: "Recent", icon: ClockIcon },
    { view: "media", label: "Videos & audio", icon: CirclePlayIcon },
    { view: "unsorted", label: "Unsorted", icon: InboxIcon, badge: stats?.orphanCount },
  ] as const

  return (
    <Sidebar className="border-none">
      <SidebarHeader className="gap-4 px-3 pt-3">
        <Link to="/" className="rounded-lg px-1 py-0.5 outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
          <Logo />
        </Link>
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" size="lg" className="h-12 w-fit gap-2.5 rounded-2xl bg-card px-5 shadow-sm" />}>
            <PlusIcon data-icon="inline-start" />
            New
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-56">
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => shell.newFolder(folderId)}>
                <FolderPlusIcon />
                New folder
              </DropdownMenuItem>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem onClick={() => shell.pickFiles(folderId)}>
                <UploadIcon />
                File upload
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarHeader>
      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupContent>
            <SidebarMenu>
              {nav.map((item) => (
                <SidebarMenuItem key={item.view}>
                  <SidebarMenuButton
                    size="lg"
                    className="h-9 rounded-full px-4"
                    isActive={onDrive && view === item.view && (item.view !== "drive" || !folderId)}
                    render={<Link to="/" search={item.view === "drive" ? {} : { view: item.view }} />}
                  >
                    <item.icon />
                    <span>{item.label}</span>
                  </SidebarMenuButton>
                  {"badge" in item && item.badge ? <SidebarMenuBadge className="right-3">{item.badge}</SidebarMenuBadge> : null}
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
        {rootFolders.length > 0 && (
          <SidebarGroup>
            <SidebarGroupLabel>Folders</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {rootFolders.map((folder) => (
                  <SidebarMenuItem key={folder.id}>
                    <SidebarMenuButton
                      className="rounded-full px-4"
                      isActive={onDrive && folderId === folder.id}
                      render={<Link to="/" search={{ folder: folder.id }} />}
                    >
                      <FolderIcon className="text-kind-folder" />
                      <span>{folder.name}</span>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        )}
      </SidebarContent>
      <SidebarFooter className="px-5 pb-5">
        <div className="flex flex-col gap-1.5 text-sm">
          <span className="flex items-center gap-2 font-medium">
            <CloudIcon className="size-4" />
            Storage
          </span>
          <span className="text-muted-foreground">
            {formatBytes(stats?.totalBytes ?? 0)} in {stats?.totalFiles ?? 0} {stats?.totalFiles === 1 ? "file" : "files"}
          </span>
          <span className="text-xs text-muted-foreground">
            {health?.telegramConfigured ? `Telegram, ${health.botCount} ${health.botCount === 1 ? "bot" : "bots"}, no quota` : "Local disk on this machine"}
          </span>
          {!health?.telegramConfigured && user?.role === "admin" && (
            <Button variant="outline" size="sm" className="mt-1 w-fit" nativeButton={false} render={<Link to="/settings" search={{ tab: "storage" }} />}>
              <SendIcon data-icon="inline-start" />
              Connect Telegram
            </Button>
          )}
        </div>
      </SidebarFooter>
    </Sidebar>
  )
}

function TopBar() {
  const { user, signOut } = useDrive()
  const navigate = useNavigate()
  const search = useSearch({ strict: false }) as { q?: string }
  const [query, setQuery] = useState(search.q ?? "")
  const inputRef = useRef<HTMLInputElement>(null)

  useEffect(() => { setQuery(search.q ?? "") }, [search.q])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null
      if (event.key !== "/" || target?.closest("input, textarea, [contenteditable]")) return
      event.preventDefault()
      inputRef.current?.focus()
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])

  // Search as you type, a short pause after the last key.
  useEffect(() => {
    const trimmed = query.trim()
    if (trimmed === (search.q ?? "")) return
    const timer = window.setTimeout(() => {
      void navigate({ to: "/", search: trimmed ? { q: trimmed } : {}, replace: Boolean(search.q) })
    }, 250)
    return () => window.clearTimeout(timer)
  }, [query, search.q, navigate])

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = query.trim()
    void navigate({ to: "/", search: trimmed ? { q: trimmed } : {} })
  }

  const initials = (user?.fullName || user?.email || "?").split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase()

  return (
    <header className="sticky top-0 z-10 flex h-16 shrink-0 items-center gap-2 bg-background/90 px-3 backdrop-blur sm:px-4">
      <SidebarTrigger className="md:hidden" />
      <form onSubmit={onSubmit} className="max-w-3xl flex-1" role="search">
        <InputGroup className="h-11 rounded-full border-transparent bg-muted px-1 has-[[data-slot=input-group-control]:focus-visible]:bg-card">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            ref={inputRef}
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={(event) => { if (event.key === "Escape") { setQuery(""); inputRef.current?.blur() } }}
            placeholder="Search in Drive"
            aria-label="Search in Drive"
          />
          <InputGroupAddon align="inline-end">
            {query ? (
              <InputGroupButton size="icon-xs" aria-label="Clear search" onClick={() => setQuery("")}>
                <XIcon />
              </InputGroupButton>
            ) : (
              <Kbd className="hidden sm:inline-flex">/</Kbd>
            )}
          </InputGroupAddon>
        </InputGroup>
      </form>
      <div className="ml-auto flex items-center gap-1">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-lg" aria-label="Settings" nativeButton={false} render={<Link to="/settings" />} />}>
            <SettingsIcon />
          </TooltipTrigger>
          <TooltipContent>Settings</TooltipContent>
        </Tooltip>
        <AppearanceMenu />
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-lg" className="rounded-full" aria-label="Account" />}>
            <Avatar>
              <AvatarFallback className="bg-primary text-primary-foreground">{initials}</AvatarFallback>
            </Avatar>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-64">
            <DropdownMenuGroup>
              <DropdownMenuLabel className="flex flex-col gap-0.5">
                <span className="text-sm font-medium text-foreground">{user?.fullName}</span>
                <span className="truncate font-normal">{user?.email}</span>
              </DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuGroup>
              <DropdownMenuItem render={<Link to="/settings" />}>
                <SettingsIcon />
                Settings
              </DropdownMenuItem>
              <DropdownMenuItem onClick={signOut}>
                <LogOutIcon />
                Sign out
              </DropdownMenuItem>
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}

function NewFolderDialog({ state, onClose }: { state: { parentId: string | null } | null; onClose: () => void }) {
  const { createFolder, folders } = useDrive()
  const [busy, setBusy] = useState(false)
  const parent = state?.parentId ? folders.find((folder) => folder.id === state.parentId) : null

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const name = String(new FormData(event.currentTarget).get("name") || "").trim()
    if (!name || !state) return
    setBusy(true)
    const folder = await createFolder(name, state.parentId)
    setBusy(false)
    if (folder) onClose()
  }

  return (
    <Dialog open={state !== null} onOpenChange={(open) => { if (!open) onClose() }}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle>New folder</DialogTitle>
          </DialogHeader>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="folder-name">{parent ? `Inside ${parent.name}` : "In My Drive"}</FieldLabel>
              <Input id="folder-name" name="name" defaultValue="Untitled folder" autoFocus onFocus={(event) => event.currentTarget.select()} required />
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" type="button" />}>Cancel</DialogClose>
            <Button type="submit" disabled={busy}>
              {busy && <Spinner data-icon="inline-start" />}
              Create
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function UploadPanel() {
  const { uploads, dismissUploads } = useDrive()
  const [collapsed, setCollapsed] = useState(false)
  if (uploads.length === 0) return null

  const active = uploads.filter((batch) => batch.state === "uploading")
  const items = uploads.flatMap((batch) => batch.names.map((name, index) => ({ key: `${batch.id}-${index}`, name, batch })))
  const title = active.length
    ? `Uploading ${active.reduce((sum, batch) => sum + batch.names.length, 0)} ${active.length === 1 && active[0].names.length === 1 ? "item" : "items"}`
    : `${items.length} ${items.length === 1 ? "upload" : "uploads"} finished`

  return (
    <Card className="fixed right-4 bottom-4 z-40 w-[min(360px,calc(100vw-2rem))] gap-0 py-0 shadow-lg">
      <CardHeader className="flex items-center bg-muted py-3">
        <CardTitle className="text-sm">{title}</CardTitle>
        <CardAction className="flex gap-1">
          <Button variant="ghost" size="icon-sm" aria-label={collapsed ? "Expand uploads" : "Collapse uploads"} onClick={() => setCollapsed(!collapsed)}>
            <ChevronDownIcon className={collapsed ? "rotate-180" : undefined} />
          </Button>
          {active.length === 0 && (
            <Button variant="ghost" size="icon-sm" aria-label="Close uploads" onClick={dismissUploads}>
              <XIcon />
            </Button>
          )}
        </CardAction>
      </CardHeader>
      {!collapsed && (
        <CardContent className="flex max-h-64 flex-col gap-3 overflow-y-auto py-3">
          {items.map(({ key, name, batch }) => (
            <div key={key} className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate">{name}</span>
                {batch.state === "uploading" && <Spinner />}
                {batch.state === "done" && <CheckCircle2Icon className="size-4 text-kind-sheet" />}
                {batch.state === "error" && <XCircleIcon className="size-4 text-destructive" />}
              </div>
              {batch.state === "uploading" && <Progress value={Math.round(batch.progress * 100)} />}
              {batch.state === "error" && <span className="text-xs text-destructive">{batch.error}</span>}
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  )
}
