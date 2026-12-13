import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import { toast } from "sonner"
import { api, readToken, writeToken, type AuthUser, type DashboardStats, type StorageFolder, type StoredFile } from "#/lib/api"
import { trigger } from "#/lib/haptics"

export interface UploadBatch {
  id: number
  names: string[]
  progress: number
  state: "uploading" | "done" | "error"
  error?: string
}

type Health = Awaited<ReturnType<typeof api.health>>

interface DriveState {
  user: AuthUser | null
  booting: boolean
  folders: StorageFolder[]
  files: StoredFile[]
  stats: DashboardStats | null
  health: Health | null
  uploads: UploadBatch[]
  refresh: () => Promise<void>
  signIn: (token: string, user: AuthUser) => Promise<void>
  signOut: () => void
  replaceToken: (token: string) => void
  reloadHealth: () => Promise<void>
  upload: (list: File[], folderId: string | null) => Promise<void>
  dismissUploads: () => void
  createFolder: (name: string, parentId: string | null) => Promise<StorageFolder | null>
  moveFile: (file: StoredFile, folderId: string | null) => Promise<void>
  removeFile: (file: StoredFile) => Promise<void>
  download: (file: StoredFile) => Promise<void>
}

const DriveContext = createContext<DriveState | null>(null)

export function useDrive() {
  const value = useContext(DriveContext)
  if (!value) throw new Error("useDrive needs DriveProvider")
  return value
}

function message(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}

export function DriveProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null)
  const [booting, setBooting] = useState(true)
  const [folders, setFolders] = useState<StorageFolder[]>([])
  const [files, setFiles] = useState<StoredFile[]>([])
  const [stats, setStats] = useState<DashboardStats | null>(null)
  const [health, setHealth] = useState<Health | null>(null)
  const [uploads, setUploads] = useState<UploadBatch[]>([])
  const batchId = useRef(0)

  const refresh = useCallback(async () => {
    const [folderRes, fileRes, statRes] = await Promise.all([api.folders(), api.files(), api.stats()])
    setFolders(folderRes.folders)
    setFiles(fileRes.files)
    setStats(statRes)
  }, [])

  useEffect(() => {
    api.health().then(setHealth).catch(() => setHealth(null))
    if (!readToken()) { setBooting(false); return }
    api.me()
      .then(async (res) => {
        setUser(res.user)
        try {
          await refresh()
        } catch (error) {
          toast.error(message(error, "Could not load your files"))
        }
      })
      .catch(() => writeToken(null))
      .finally(() => setBooting(false))
  }, [refresh])

  // Telegram sends finish after the upload returns, so poll while any file is still queued.
  const pending = files.some((file) => file.uploadStatus === "queued" || file.uploadStatus === "running")
  useEffect(() => {
    if (!pending || !user) return
    const timer = window.setInterval(() => { void refresh().catch(() => {}) }, 2500)
    return () => window.clearInterval(timer)
  }, [pending, user, refresh])

  const signIn = useCallback(async (token: string, next: AuthUser) => {
    writeToken(token)
    setUser(next)
    await refresh()
  }, [refresh])

  const signOut = useCallback(() => {
    writeToken(null)
    setUser(null)
    setFiles([])
    setFolders([])
    setStats(null)
  }, [])

  const reloadHealth = useCallback(async () => {
    setHealth(await api.health().catch(() => null))
  }, [])

  const upload = useCallback(async (list: File[], folderId: string | null) => {
    if (list.length === 0) return
    const id = ++batchId.current
    setUploads((prev) => [...prev, { id, names: list.map((file) => file.name), progress: 0, state: "uploading" }])
    const patch = (next: Partial<UploadBatch>) => setUploads((prev) => prev.map((batch) => batch.id === id ? { ...batch, ...next } : batch))
    try {
      const result = await api.uploadWithProgress(list, folderId, (progress) => patch({ progress }))
      patch({ progress: 1, state: "done" })
      const reused = result.files.filter((file) => file.duplicateOf).length
      if (reused) toast(`${reused} ${reused === 1 ? "file was" : "files were"} already stored, kept the existing copy`)
      trigger("success")
      await refresh()
    } catch (error) {
      patch({ state: "error", error: message(error, "Upload failed") })
      trigger("error")
    }
  }, [refresh])

  const createFolder = useCallback(async (name: string, parentId: string | null) => {
    try {
      const res = await api.createFolder(name, parentId)
      trigger("success")
      toast.success(`Created "${res.folder.name}"`)
      await refresh()
      return res.folder
    } catch (error) {
      trigger("error")
      toast.error(message(error, "Could not create the folder"))
      return null
    }
  }, [refresh])

  const moveFile = useCallback(async (file: StoredFile, folderId: string | null) => {
    try {
      await api.move(file.id, folderId)
      const target = folderId ? folders.find((folder) => folder.id === folderId)?.name : "My Drive"
      toast.success(`Moved "${file.fileName}" to ${target ?? "folder"}`)
      await refresh()
    } catch (error) {
      toast.error(message(error, "Could not move the file"))
    }
  }, [folders, refresh])

  const removeFile = useCallback(async (file: StoredFile) => {
    try {
      await api.remove(file.id)
      trigger("success")
      toast.success(`Deleted "${file.fileName}"`)
      await refresh()
    } catch (error) {
      trigger("error")
      toast.error(message(error, "Could not delete the file"))
    }
  }, [refresh])

  const download = useCallback(async (file: StoredFile) => {
    const id = toast.loading(`Downloading "${file.fileName}"`)
    try {
      await api.download(file)
      toast.success(`Downloaded "${file.fileName}"`, { id })
    } catch (error) {
      toast.error(message(error, "Download failed"), { id })
    }
  }, [])

  const value = useMemo<DriveState>(() => ({
    user, booting, folders, files, stats, health, uploads,
    refresh, signIn, signOut, upload, reloadHealth,
    replaceToken: writeToken,
    dismissUploads: () => setUploads((prev) => prev.filter((batch) => batch.state === "uploading")),
    createFolder, moveFile, removeFile, download,
  }), [user, booting, folders, files, stats, health, uploads, refresh, signIn, signOut, upload, reloadHealth, createFolder, moveFile, removeFile, download])

  return <DriveContext.Provider value={value}>{children}</DriveContext.Provider>
}
