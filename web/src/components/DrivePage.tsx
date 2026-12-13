import { useEffect, useMemo, useRef, useState, type ComponentType, type DragEvent, type ReactNode } from "react"
import { Link, useNavigate } from "@tanstack/react-router"
import {
  ChevronDownIcon,
  ChevronRightIcon,
  CloudUploadIcon,
  DownloadIcon,
  EllipsisVerticalIcon,
  ExternalLinkIcon,
  FolderIcon,
  FolderInputIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  HardDriveIcon,
  LayoutGridIcon,
  ListIcon,
  SearchXIcon,
  Trash2Icon,
  UploadIcon,
} from "lucide-react"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Breadcrumb, BreadcrumbItem, BreadcrumbLink, BreadcrumbList, BreadcrumbSeparator } from "@/components/ui/breadcrumb"
import { Button } from "@/components/ui/button"
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuGroup,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuSub,
  ContextMenuSubContent,
  ContextMenuSubTrigger,
  ContextMenuTrigger,
} from "@/components/ui/context-menu"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group"
import { useShell, type DriveView } from "#/components/AppShell"
import { api, formatBytes, type StorageFolder, type StoredFile } from "#/lib/api"
import { useDrive } from "#/lib/drive"
import { FILTERS, KIND_META, canPreview, formatDate, kindOf, matchesFilter, type FilterId } from "#/lib/files"
import { cn } from "@/lib/utils"

type Layout = "list" | "grid"
const LAYOUT_KEY = "tgdrive-layout"

const VIEW_TITLE: Record<Exclude<DriveView, "drive">, string> = {
  recent: "Recent",
  media: "Videos & audio",
  unsorted: "Unsorted",
}

const VIEW_HINT: Record<Exclude<DriveView, "drive">, string> = {
  recent: "Everything you added, newest first.",
  media: "Video and audio files play in the browser.",
  unsorted: "Files the channel import found that are not in a folder yet.",
}

export function DrivePage({ view, folderId, query }: { view: DriveView; folderId: string | null; query: string }) {
  const drive = useDrive()
  const shell = useShell()
  const navigate = useNavigate()
  const [filter, setFilter] = useState<FilterId>("all")
  const [layout, setLayout] = useState<Layout>("list")
  const [selected, setSelected] = useState<string | null>(null)
  const [pendingDelete, setPendingDelete] = useState<StoredFile | null>(null)
  const [results, setResults] = useState<StoredFile[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [dragging, setDragging] = useState(false)
  const dragDepth = useRef(0)

  useEffect(() => {
    try {
      const saved = localStorage.getItem(LAYOUT_KEY)
      if (saved === "grid" || saved === "list") setLayout(saved)
    } catch { /* default to list */ }
  }, [])

  useEffect(() => {
    if (!query) { setResults(null); return }
    let live = true
    setSearching(true)
    api.search(query)
      .then((res) => { if (live) setResults(res.files) })
      .catch(() => { if (live) setResults([]) })
      .finally(() => { if (live) setSearching(false) })
    return () => { live = false }
  }, [query, drive.files])

  useEffect(() => { setSelected(null) }, [view, folderId, query])

  const crumbs = useMemo(() => {
    const chain: StorageFolder[] = []
    let cursor = folderId
    while (cursor) {
      const folder = drive.folders.find((item) => item.id === cursor)
      if (!folder) break
      chain.unshift(folder)
      cursor = folder.parentId
    }
    return chain
  }, [folderId, drive.folders])

  const inDrive = !query && view === "drive"
  const folders = inDrive && filter === "all" ? drive.folders.filter((folder) => folder.parentId === folderId) : []
  const files = useMemo(() => {
    let list: StoredFile[]
    if (query) list = results ?? []
    else if (view === "recent") list = [...drive.files].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt)).slice(0, 100)
    else if (view === "media") list = drive.files.filter((file) => { const kind = kindOf(file); return kind === "video" || kind === "audio" })
    else if (view === "unsorted") list = drive.files.filter((file) => file.isOrphan)
    else list = drive.files.filter((file) => file.folderId === folderId && !file.isOrphan)
    return list.filter((file) => matchesFilter(file, filter))
  }, [query, results, view, drive.files, folderId, filter])

  function setLayoutSaved(next: Layout) {
    setLayout(next)
    try { localStorage.setItem(LAYOUT_KEY, next) } catch { /* optional */ }
  }

  function openFolder(folder: StorageFolder) {
    void navigate({ to: "/", search: { folder: folder.id } })
  }

  function openFile(file: StoredFile) {
    if (canPreview(file)) void navigate({ to: "/file/$id", params: { id: file.id } })
    else void drive.download(file)
  }

  const uploadTarget = inDrive ? folderId : null

  function onDragEnter(event: DragEvent) {
    if (!event.dataTransfer.types.includes("Files")) return
    event.preventDefault()
    dragDepth.current += 1
    setDragging(true)
  }
  function onDragLeave() {
    dragDepth.current = Math.max(0, dragDepth.current - 1)
    if (dragDepth.current === 0) setDragging(false)
  }
  function onDrop(event: DragEvent) {
    event.preventDefault()
    dragDepth.current = 0
    setDragging(false)
    void drive.upload(Array.from(event.dataTransfer.files), uploadTarget)
  }

  const here = crumbs.at(-1)?.name ?? "My Drive"
  const loading = drive.booting || (query && searching && results === null)
  const nothing = !loading && folders.length === 0 && files.length === 0

  return (
    <div
      className="relative flex min-h-0 flex-1 flex-col"
      onDragEnter={onDragEnter}
      onDragOver={(event) => { if (event.dataTransfer.types.includes("Files")) event.preventDefault() }}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
      onClick={(event) => { if (event.target === event.currentTarget) setSelected(null) }}
    >
      <div className="mx-2 mb-2 flex min-h-0 flex-1 flex-col rounded-2xl bg-card sm:mr-4 sm:ml-0">
        <div className="flex flex-col gap-3 px-4 pt-4 sm:px-6">
          <div className="flex min-h-10 items-center gap-2">
            {query ? (
              <h1 className="text-xl font-normal sm:text-2xl">
                Results for <span className="font-medium">"{query}"</span>
              </h1>
            ) : view !== "drive" ? (
              <div className="flex flex-col">
                <h1 className="text-xl font-normal sm:text-2xl">{VIEW_TITLE[view]}</h1>
              </div>
            ) : (
              <Breadcrumb className="min-w-0">
                <BreadcrumbList className="flex-nowrap text-xl sm:text-2xl">
                  {crumbs.length > 0 && (
                    <>
                      <BreadcrumbItem className="shrink-0">
                        <BreadcrumbLink render={<Link to="/" search={{}} />} className="rounded-full px-2 py-1 font-normal hover:bg-muted">My Drive</BreadcrumbLink>
                      </BreadcrumbItem>
                      {crumbs.slice(0, -1).map((crumb) => (
                        <CrumbLink key={crumb.id} folder={crumb} />
                      ))}
                      <BreadcrumbSeparator><ChevronRightIcon /></BreadcrumbSeparator>
                    </>
                  )}
                  <BreadcrumbItem className="min-w-0">
                    <DropdownMenu>
                      <DropdownMenuTrigger render={<Button variant="ghost" className="h-10 min-w-0 gap-1 rounded-full px-3 text-xl font-normal text-foreground sm:text-2xl" />}>
                        <span className="truncate">{here}</span>
                        <ChevronDownIcon data-icon="inline-end" />
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start" className="w-56">
                        <DropdownMenuGroup>
                          <DropdownMenuItem onClick={() => shell.newFolder(folderId)}>
                            <FolderPlusIcon />
                            New folder
                          </DropdownMenuItem>
                          <DropdownMenuItem onClick={() => shell.pickFiles(folderId)}>
                            <UploadIcon />
                            Upload files
                          </DropdownMenuItem>
                        </DropdownMenuGroup>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
            )}
            <ToggleGroup
              className="ml-auto"
              variant="outline"
              value={[layout]}
              onValueChange={(value: string[]) => { if (value[0]) setLayoutSaved(value[0] as Layout) }}
              aria-label="Layout"
              spacing={0}
            >
              <ToggleGroupItem value="list" aria-label="List layout" className="rounded-l-full px-3">
                <ListIcon />
              </ToggleGroupItem>
              <ToggleGroupItem value="grid" aria-label="Grid layout" className="rounded-r-full px-3">
                <LayoutGridIcon />
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
          {view !== "drive" && !query && <p className="-mt-2 text-sm text-muted-foreground">{VIEW_HINT[view]}</p>}
          <ToggleGroup
            value={[filter]}
            onValueChange={(value: string[]) => setFilter((value[0] as FilterId) ?? "all")}
            variant="outline"
            size="sm"
            className="flex-wrap"
            aria-label="Filter by type"
          >
            {FILTERS.map((item) => (
              <ToggleGroupItem key={item.id} value={item.id} className="rounded-lg px-3">
                {item.label}
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto px-2 pt-3 pb-6 sm:px-4">
          {loading ? (
            <LoadingRows />
          ) : nothing ? (
            <EmptyState view={view} query={query} filtered={filter !== "all"} onUpload={() => shell.pickFiles(uploadTarget)} onClear={() => setFilter("all")} />
          ) : layout === "list" ? (
            <ListLayout
              folders={folders}
              files={files}
              selected={selected}
              showLocation={Boolean(query) || view !== "drive"}
              onSelect={setSelected}
              onOpenFolder={openFolder}
              onOpenFile={openFile}
              onDelete={setPendingDelete}
            />
          ) : (
            <GridLayout
              folders={folders}
              files={files}
              selected={selected}
              onSelect={setSelected}
              onOpenFolder={openFolder}
              onOpenFile={openFile}
              onDelete={setPendingDelete}
            />
          )}
        </div>
      </div>

      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-20 mx-2 mb-2 flex items-end justify-center rounded-2xl border-2 border-primary bg-primary/10 pb-10 sm:mr-4 sm:ml-0">
          <div className="flex items-center gap-3 rounded-full bg-primary px-5 py-3 text-primary-foreground shadow-lg">
            <CloudUploadIcon className="size-5" />
            Drop files to upload them to <strong className="font-semibold">{inDrive ? here : "My Drive"}</strong>
          </div>
        </div>
      )}

      <AlertDialog open={pendingDelete !== null} onOpenChange={(open) => { if (!open) setPendingDelete(null) }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete "{pendingDelete?.fileName}"?</AlertDialogTitle>
            <AlertDialogDescription>
              The file leaves your drive and its index entry is removed. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => { if (pendingDelete) void drive.removeFile(pendingDelete); setPendingDelete(null) }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function CrumbLink({ folder }: { folder: StorageFolder }) {
  return (
    <>
      <BreadcrumbSeparator><ChevronRightIcon /></BreadcrumbSeparator>
      <BreadcrumbItem className="min-w-0">
        <BreadcrumbLink render={<Link to="/" search={{ folder: folder.id }} />} className="truncate rounded-full px-2 py-1 font-normal hover:bg-muted">
          {folder.name}
        </BreadcrumbLink>
      </BreadcrumbItem>
    </>
  )
}

interface LayoutProps {
  folders: StorageFolder[]
  files: StoredFile[]
  selected: string | null
  onSelect: (id: string | null) => void
  onOpenFolder: (folder: StorageFolder) => void
  onOpenFile: (file: StoredFile) => void
  onDelete: (file: StoredFile) => void
}

function ListLayout({ folders, files, selected, showLocation, onSelect, onOpenFolder, onOpenFile, onDelete }: LayoutProps & { showLocation: boolean }) {
  return (
    <Table>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className="pl-3">Name</TableHead>
          <TableHead className="hidden w-40 md:table-cell">{showLocation ? "Location" : "Owner"}</TableHead>
          <TableHead className="hidden w-36 sm:table-cell">Added</TableHead>
          <TableHead className="hidden w-28 lg:table-cell">Size</TableHead>
          <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {folders.map((folder) => (
          <ContextMenu key={folder.id}>
            <ContextMenuTrigger
              render={
                <TableRow
                  data-state={selected === folder.id ? "selected" : undefined}
                  tabIndex={0}
                  className="cursor-default select-none data-[state=selected]:bg-accent"
                  onClick={() => onSelect(folder.id)}
                  onDoubleClick={() => onOpenFolder(folder)}
                  onKeyDown={(event) => { if (event.key === "Enter") onOpenFolder(folder) }}
                />
              }
            >
              <TableCell className="pl-3">
                <span className="flex items-center gap-3">
                  <FolderIcon className="size-5 shrink-0 fill-current text-kind-folder" />
                  <span className="truncate font-medium">{folder.name}</span>
                </span>
              </TableCell>
              <TableCell className="hidden text-muted-foreground md:table-cell">me</TableCell>
              <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(folder.createdAt)}</TableCell>
              <TableCell className="hidden text-muted-foreground lg:table-cell">—</TableCell>
              <TableCell>
                <Button variant="ghost" size="icon-sm" aria-label={`Open ${folder.name}`} onClick={(event) => { event.stopPropagation(); onOpenFolder(folder) }}>
                  <FolderOpenIcon />
                </Button>
              </TableCell>
            </ContextMenuTrigger>
            <ContextMenuContent className="w-52">
              <ContextMenuGroup>
                <ContextMenuItem onClick={() => onOpenFolder(folder)}>
                  <FolderOpenIcon />
                  Open
                </ContextMenuItem>
              </ContextMenuGroup>
            </ContextMenuContent>
          </ContextMenu>
        ))}
        {files.map((file) => {
          const meta = KIND_META[kindOf(file)]
          return (
            <ContextMenu key={file.id}>
              <ContextMenuTrigger
                render={
                  <TableRow
                    data-state={selected === file.id ? "selected" : undefined}
                    tabIndex={0}
                    className="cursor-default select-none data-[state=selected]:bg-accent"
                    onClick={() => onSelect(file.id)}
                    onDoubleClick={() => onOpenFile(file)}
                    onKeyDown={(event) => { if (event.key === "Enter") onOpenFile(file) }}
                  />
                }
              >
                <TableCell className="max-w-0 pl-3">
                  <span className="flex min-w-0 items-center gap-3">
                    <meta.icon className={cn("size-5 shrink-0", meta.tone)} />
                    <span className="truncate font-medium">{file.fileName}</span>
                    <StatusBadge file={file} />
                  </span>
                </TableCell>
                <TableCell className="hidden truncate text-muted-foreground md:table-cell">
                  {showLocation ? (file.isOrphan ? "Unsorted" : file.folderName || "My Drive") : "me"}
                </TableCell>
                <TableCell className="hidden text-muted-foreground sm:table-cell">{formatDate(file.uploadedAt)}</TableCell>
                <TableCell className="hidden text-muted-foreground lg:table-cell">{formatBytes(file.sizeBytes)}</TableCell>
                <TableCell>
                  <FileDropdown file={file} onOpen={onOpenFile} onDelete={onDelete} />
                </TableCell>
              </ContextMenuTrigger>
              <FileContextContent file={file} onOpen={onOpenFile} onDelete={onDelete} />
            </ContextMenu>
          )
        })}
      </TableBody>
    </Table>
  )
}

function GridLayout({ folders, files, selected, onSelect, onOpenFolder, onOpenFile, onDelete }: LayoutProps) {
  return (
    <div className="flex flex-col gap-6 px-2">
      {folders.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium">Folders</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {folders.map((folder) => (
              <ContextMenu key={folder.id}>
                <ContextMenuTrigger
                  render={
                    <button
                      type="button"
                      data-state={selected === folder.id ? "selected" : undefined}
                      className="flex h-12 items-center gap-3 rounded-xl bg-muted px-4 text-left text-sm font-medium outline-none select-none hover:bg-[color-mix(in_oklab,var(--muted),var(--foreground)_6%)] focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=selected]:bg-accent"
                      onClick={() => onSelect(folder.id)}
                      onDoubleClick={() => onOpenFolder(folder)}
                      onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); onOpenFolder(folder) } }}
                    />
                  }
                >
                  <FolderIcon className="size-5 shrink-0 fill-current text-kind-folder" />
                  <span className="truncate">{folder.name}</span>
                </ContextMenuTrigger>
                <ContextMenuContent className="w-52">
                  <ContextMenuGroup>
                    <ContextMenuItem onClick={() => onOpenFolder(folder)}>
                      <FolderOpenIcon />
                      Open
                    </ContextMenuItem>
                  </ContextMenuGroup>
                </ContextMenuContent>
              </ContextMenu>
            ))}
          </div>
        </section>
      )}
      {files.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-sm font-medium">Files</h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
            {files.map((file) => {
              const meta = KIND_META[kindOf(file)]
              return (
                <ContextMenu key={file.id}>
                  <ContextMenuTrigger
                    render={
                      <div
                        role="button"
                        tabIndex={0}
                        data-state={selected === file.id ? "selected" : undefined}
                        className="group flex flex-col gap-2 rounded-xl bg-muted p-2 outline-none select-none hover:bg-[color-mix(in_oklab,var(--muted),var(--foreground)_6%)] focus-visible:ring-3 focus-visible:ring-ring/50 data-[state=selected]:bg-accent"
                        onClick={() => onSelect(file.id)}
                        onDoubleClick={() => onOpenFile(file)}
                        onKeyDown={(event) => { if (event.key === "Enter") onOpenFile(file) }}
                      />
                    }
                  >
                    <div className="flex min-w-0 items-center gap-2 pl-1">
                      <meta.icon className={cn("size-4 shrink-0", meta.tone)} />
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{file.fileName}</span>
                      <FileDropdown file={file} onOpen={onOpenFile} onDelete={onDelete} />
                    </div>
                    <Thumb file={file} />
                    <div className="flex items-center justify-between gap-2 px-1 pb-0.5 text-xs text-muted-foreground">
                      <span>{formatDate(file.uploadedAt)}</span>
                      <StatusBadge file={file} />
                      {file.uploadStatus === "stored" && <span>{formatBytes(file.sizeBytes)}</span>}
                    </div>
                  </ContextMenuTrigger>
                  <FileContextContent file={file} onOpen={onOpenFile} onDelete={onDelete} />
                </ContextMenu>
              )
            })}
          </div>
        </section>
      )}
    </div>
  )
}

const thumbCache = new Map<string, Promise<string>>()

function Thumb({ file }: { file: StoredFile }) {
  const kind = kindOf(file)
  const meta = KIND_META[kind]
  const [src, setSrc] = useState<string | null>(null)
  const loadable = kind === "image" && file.sizeBytes < 15 * 1024 * 1024

  useEffect(() => {
    if (!loadable) return
    let live = true
    let pending = thumbCache.get(file.id)
    if (!pending) {
      pending = api.blob(file.id).then((blob) => URL.createObjectURL(blob))
      thumbCache.set(file.id, pending)
      pending.catch(() => thumbCache.delete(file.id))
    }
    pending.then((url) => { if (live) setSrc(url) }).catch(() => {})
    return () => { live = false }
  }, [file.id, loadable])

  return (
    <div className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-card">
      {src ? (
        <img src={src} alt="" className="size-full object-cover" draggable={false} />
      ) : (
        <meta.icon className={cn("size-14 opacity-80", meta.tone)} strokeWidth={1.25} />
      )}
    </div>
  )
}

function StatusBadge({ file }: { file: StoredFile }) {
  if (file.uploadStatus === "stored") return null
  const label = { queued: "Queued", running: "Sending", error: "Failed" }[file.uploadStatus]
  return (
    <Badge variant={file.uploadStatus === "error" ? "destructive" : "secondary"} className="shrink-0">
      {label}
    </Badge>
  )
}

interface MenuParts {
  Group: ComponentType<{ children: ReactNode }>
  Item: ComponentType<{ children: ReactNode; onClick?: () => void; variant?: "default" | "destructive" }>
  Separator: ComponentType
  Sub: ComponentType<{ children: ReactNode }>
  SubTrigger: ComponentType<{ children: ReactNode }>
  SubContent: ComponentType<{ children: ReactNode; className?: string }>
}

const DROPDOWN: MenuParts = {
  Group: DropdownMenuGroup,
  Item: DropdownMenuItem,
  Separator: DropdownMenuSeparator,
  Sub: DropdownMenuSub,
  SubTrigger: DropdownMenuSubTrigger,
  SubContent: DropdownMenuSubContent,
}

const CONTEXT: MenuParts = {
  Group: ContextMenuGroup,
  Item: ContextMenuItem,
  Separator: ContextMenuSeparator,
  Sub: ContextMenuSub,
  SubTrigger: ContextMenuSubTrigger,
  SubContent: ContextMenuSubContent,
}

function FileMenuItems({ parts: M, file, onOpen, onDelete }: { parts: MenuParts; file: StoredFile; onOpen: (file: StoredFile) => void; onDelete: (file: StoredFile) => void }) {
  const drive = useDrive()
  const preview = canPreview(file)
  return (
    <>
      <M.Group>
        {preview && (
          <M.Item onClick={() => onOpen(file)}>
            <ExternalLinkIcon />
            Open
          </M.Item>
        )}
        <M.Item onClick={() => void drive.download(file)}>
          <DownloadIcon />
          Download
        </M.Item>
        <M.Sub>
          <M.SubTrigger>
            <FolderInputIcon />
            Move to
          </M.SubTrigger>
          <M.SubContent className="max-h-72 w-52 overflow-y-auto">
            <M.Group>
              <M.Item onClick={() => void drive.moveFile(file, null)}>
                <HardDriveIcon />
                My Drive
              </M.Item>
              {drive.folders.filter((folder) => folder.id !== file.folderId).map((folder) => (
                <M.Item key={folder.id} onClick={() => void drive.moveFile(file, folder.id)}>
                  <FolderIcon />
                  {folder.name}
                </M.Item>
              ))}
            </M.Group>
          </M.SubContent>
        </M.Sub>
      </M.Group>
      <M.Separator />
      <M.Group>
        <M.Item variant="destructive" onClick={() => onDelete(file)}>
          <Trash2Icon />
          Delete
        </M.Item>
      </M.Group>
    </>
  )
}

function FileDropdown({ file, onOpen, onDelete }: { file: StoredFile; onOpen: (file: StoredFile) => void; onDelete: (file: StoredFile) => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="ghost" size="icon-sm" aria-label={`Actions for ${file.fileName}`} onClick={(event) => event.stopPropagation()} onDoubleClick={(event) => event.stopPropagation()} />}
      >
        <EllipsisVerticalIcon />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52">
        <FileMenuItems parts={DROPDOWN} file={file} onOpen={onOpen} onDelete={onDelete} />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function FileContextContent({ file, onOpen, onDelete }: { file: StoredFile; onOpen: (file: StoredFile) => void; onDelete: (file: StoredFile) => void }) {
  return (
    <ContextMenuContent className="w-52">
      <FileMenuItems parts={CONTEXT} file={file} onOpen={onOpen} onDelete={onDelete} />
    </ContextMenuContent>
  )
}

function LoadingRows() {
  return (
    <div className="flex flex-col gap-3 px-3 pt-2">
      {Array.from({ length: 7 }, (_, index) => (
        <div key={index} className="flex items-center gap-3">
          <Skeleton className="size-5 rounded" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="hidden h-4 w-24 sm:block" />
        </div>
      ))}
    </div>
  )
}

function EmptyState({ view, query, filtered, onUpload, onClear }: { view: DriveView; query: string; filtered: boolean; onUpload: () => void; onClear: () => void }) {
  if (query) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyMedia variant="icon"><SearchXIcon /></EmptyMedia>
          <EmptyTitle>No matches</EmptyTitle>
          <EmptyDescription>Nothing in your drive matches "{query}". Search looks at file names and types, and matches the start of words.</EmptyDescription>
        </EmptyHeader>
      </Empty>
    )
  }
  if (filtered) {
    return (
      <Empty>
        <EmptyHeader>
          <EmptyTitle>Nothing of that type here</EmptyTitle>
          <EmptyDescription>Try another filter, or show everything.</EmptyDescription>
        </EmptyHeader>
        <EmptyContent>
          <Button variant="outline" onClick={onClear}>Show all</Button>
        </EmptyContent>
      </Empty>
    )
  }
  const copy = {
    drive: { title: "Drop files here", text: "Or use the New button. Files upload to the folder you're in." },
    recent: { title: "No files yet", text: "Anything you upload shows up here first." },
    media: { title: "No videos or audio", text: "Upload a video or audio file and it plays right in the browser." },
    unsorted: { title: "Nothing unsorted", text: "When the channel import finds new files, they wait here until you move them into a folder." },
  }[view]
  return (
    <Empty>
      <EmptyHeader>
        <EmptyMedia variant="icon"><CloudUploadIcon /></EmptyMedia>
        <EmptyTitle>{copy.title}</EmptyTitle>
        <EmptyDescription>{copy.text}</EmptyDescription>
      </EmptyHeader>
      {(view === "drive" || view === "recent") && (
        <EmptyContent>
          <Button onClick={onUpload}>
            <UploadIcon data-icon="inline-start" />
            Upload files
          </Button>
        </EmptyContent>
      )}
    </Empty>
  )
}
