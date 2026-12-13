export interface AuthUser {
  id: string
  fullName: string
  email: string
  createdAt: string
  role: string
}

export interface StorageFolder {
  id: string
  userId: string
  name: string
  parentId: string | null
  createdAt: string
}

export interface StoredFile {
  id: string
  userId: string
  folderId: string | null
  folderName: string
  fileName: string
  mimeType: string
  category: string
  sizeBytes: number
  storageMode: "telegram-bot-api" | "local-relay"
  uploadedAt: string
  isOrphan: boolean
  uploadStatus: "stored" | "queued" | "running" | "error"
  duplicateOf?: string | null
}

export interface DashboardStats {
  totalFiles: number
  totalBytes: number
  folderCount: number
  orphanCount: number
}

export interface AdminState {
  telegram: {
    configured: boolean
    bots: { id: string; hint: string; username: string }[]
    storageChatId: string
    source: { bots: SettingSource; chat: SettingSource }
  }
  import: {
    schedule: string
    ownerEmail: string
    nextRun: string | null
    runs: { id: string; status: string; detail: string; startedAt: string; finishedAt: string | null }[]
  }
  queue: { queued: number; running: number; error: number; local: number }
  limits: { maxUploadMb: number; telegramLimitMb: number }
  security: { sessionHours: number; allowSignups: boolean; secretSource: "env" | "app" }
  users: { id: string; fullName: string; email: string; isAdmin: boolean; fileCount: number; createdAt: string }[]
}

export type SettingSource = "app" | "env" | "default"

export interface SettingsPatch {
  storageChatId?: string
  importSchedule?: string
  importOwnerEmail?: string
  maxUploadMb?: number
  sessionHours?: number
  allowSignups?: boolean
}

export interface TelegramCheck {
  checkedAt: string
  ok: boolean
  bots: {
    id: string
    hint: string
    ok: boolean
    error?: string | null
    bot?: { id: string; username: string; name: string }
    chat?: { ok: boolean; title?: string; type?: string; status?: string; error?: string | null }
  }[]
}

const TOKEN_KEY = "tgdrive.token"

export function readToken() {
  if (typeof window === "undefined") return null
  return localStorage.getItem(TOKEN_KEY)
}

export function writeToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers)
  const token = readToken()
  if (token) headers.set("Authorization", `Bearer ${token}`)
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json")
  }
  const response = await fetch(path, { ...init, headers })
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = (await response.json()) as { error?: string }
      if (body.error) message = body.error
    } catch { /* status is enough */ }
    throw new Error(message)
  }
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

export const api = {
  register: (fullName: string, email: string, password: string) =>
    request<{ token: string; user: AuthUser }>("/api/auth/register", { method: "POST", body: JSON.stringify({ fullName, email, password }) }),
  login: (email: string, password: string) =>
    request<{ token: string; user: AuthUser }>("/api/auth/login", { method: "POST", body: JSON.stringify({ email, password }) }),
  me: () => request<{ user: AuthUser }>("/api/auth/me"),
  health: () => request<{ status: string; telegramConfigured: boolean; botCount: number; importScheduled: boolean; signupsOpen: boolean }>("/api/health"),
  admin: {
    settings: () => request<AdminState>("/api/admin/settings"),
    update: (patch: SettingsPatch) => request<AdminState>("/api/admin/settings", { method: "PATCH", body: JSON.stringify(patch) }),
    addBot: (token: string) =>
      request<AdminState & { bot: { id: string; username: string; name: string } }>("/api/admin/telegram/bots", { method: "POST", body: JSON.stringify({ token }) }),
    removeBot: (id: string) => request<AdminState>(`/api/admin/telegram/bots/${encodeURIComponent(id)}`, { method: "DELETE" }),
    check: () => request<TelegramCheck>("/api/admin/telegram/check", { method: "POST" }),
    discover: () => request<{ chats: { id: string; title: string; type: string }[]; errors: string[] }>("/api/admin/telegram/discover", { method: "POST" }),
    testUpload: () => request<{ ok: boolean }>("/api/admin/telegram/test-upload", { method: "POST" }),
    sendLocal: () => request<AdminState & { queued: number }>("/api/admin/queue/send-local", { method: "POST" }),
    retry: () => request<AdminState & { queued: number }>("/api/admin/queue/retry", { method: "POST" }),
    runImport: () =>
      request<AdminState & { result: { status: string; detail?: string; added: number; skipped: number } }>("/api/admin/import/run", { method: "POST" }),
    rotate: () => request<{ token: string }>("/api/admin/sessions/rotate", { method: "POST" }),
    setAdmin: (userId: string, isAdmin: boolean) =>
      request<AdminState>(`/api/admin/users/${encodeURIComponent(userId)}`, { method: "PATCH", body: JSON.stringify({ isAdmin }) }),
  },
  folders: () => request<{ folders: StorageFolder[] }>("/api/folders"),
  createFolder: (name: string, parentId: string | null) =>
    request<{ folder: StorageFolder }>("/api/folders", { method: "POST", body: JSON.stringify({ name, parentId }) }),
  files: () => request<{ files: StoredFile[] }>("/api/files"),
  search: (query: string) => request<{ files: StoredFile[] }>(`/api/search?q=${encodeURIComponent(query)}`),
  stats: () => request<DashboardStats>("/api/dashboard/stats"),
  upload: (files: File[], folderId: string | null) => {
    const form = new FormData()
    if (folderId) form.append("folderId", folderId)
    for (const file of files) form.append("files", file)
    return request<{ files: StoredFile[] }>("/api/files/upload", { method: "POST", body: form })
  },
  uploadWithProgress(files: File[], folderId: string | null, onProgress: (fraction: number) => void) {
    return new Promise<{ files: StoredFile[] }>((resolve, reject) => {
      const form = new FormData()
      if (folderId) form.append("folderId", folderId)
      for (const file of files) form.append("files", file)
      const xhr = new XMLHttpRequest()
      xhr.open("POST", "/api/files/upload")
      const token = readToken()
      if (token) xhr.setRequestHeader("Authorization", `Bearer ${token}`)
      xhr.upload.onprogress = (event) => { if (event.lengthComputable) onProgress(event.loaded / event.total) }
      xhr.onload = () => {
        let body: { files?: StoredFile[]; error?: string; detail?: string } = {}
        try { body = JSON.parse(xhr.responseText) } catch { /* status is enough */ }
        if (xhr.status >= 200 && xhr.status < 300) resolve({ files: body.files ?? [] })
        else reject(new Error(body.error || body.detail || `Upload failed (${xhr.status})`))
      }
      xhr.onerror = () => reject(new Error("Upload failed, the API did not answer"))
      xhr.send(form)
    })
  },
  async blob(fileId: string) {
    const headers = new Headers()
    const token = readToken()
    if (token) headers.set("Authorization", `Bearer ${token}`)
    const response = await fetch(`/api/files/${fileId}/download?inline=1`, { headers })
    if (!response.ok) throw new Error(`Could not load the file (${response.status})`)
    return response.blob()
  },
  file: (fileId: string) => request<{ file: StoredFile }>(`/api/files/${fileId}`),
  move: (fileId: string, folderId: string | null) =>
    request<{ file: StoredFile }>(`/api/files/${fileId}/move`, { method: "PATCH", body: JSON.stringify({ folderId }) }),
  remove: (fileId: string) => request<{ ok: boolean }>(`/api/files/${fileId}`, { method: "DELETE" }),
  async download(file: StoredFile) {
    const headers = new Headers()
    const token = readToken()
    if (token) headers.set("Authorization", `Bearer ${token}`)
    const response = await fetch(`/api/files/${file.id}/download`, { headers })
    if (!response.ok) throw new Error(`Download failed (${response.status})`)
    const blob = await response.blob()
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = file.fileName
    link.click()
    URL.revokeObjectURL(url)
  },
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const units = ["KB", "MB", "GB", "TB"]
  let value = bytes / 1024
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`
}
