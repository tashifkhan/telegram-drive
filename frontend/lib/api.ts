export interface AuthUser {
  id: string;
  fullName: string;
  email: string;
  createdAt: string;
  role: string;
}

export interface StorageFolder {
  id: string;
  userId: string;
  name: string;
  parentId: string | null;
  createdAt: string;
}

export interface StoredFile {
  id: string;
  userId: string;
  folderId: string | null;
  folderName: string;
  fileName: string;
  mimeType: string;
  category: string;
  sizeBytes: number;
  sha256: string;
  telegramFileId: string;
  telegramMessageId: number;
  telegramChannelRef: string;
  storageMode: "telegram-bot-api" | "local-relay";
  uploadedAt: string;
  isOrphan: boolean;
  uploadStatus: "stored" | "queued" | "running" | "error";
  duplicateOf?: string | null;
}

export interface DashboardStats {
  mode: string;
  totalFiles: number;
  totalBytes: number;
  folderCount: number;
  orphanCount: number;
  categoryBreakdown: Array<{ category: string; count: number; totalBytes: number }>;
}

const TOKEN_KEY = "tgdrive.token";

export function apiBase(): string {
  const configured = process.env.NEXT_PUBLIC_API_BASE_URL;
  if (configured) return configured.replace(/\/$/, "");
  return "";
}

export function readToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function writeToken(token: string | null): void {
  if (token) window.localStorage.setItem(TOKEN_KEY, token);
  else window.localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  const token = readToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${apiBase()}${path}`, { ...init, headers });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = (await response.json()) as { error?: string };
      if (body.error) message = body.error;
    } catch {
      /* the status line is enough */
    }
    throw new Error(message);
  }
  if (response.status === 204) return undefined as T;
  return (await response.json()) as T;
}

export const api = {
  register(fullName: string, email: string, password: string) {
    return request<{ token: string; user: AuthUser }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ fullName, email, password }),
    });
  },
  login(email: string, password: string) {
    return request<{ token: string; user: AuthUser }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
  },
  me() {
    return request<{ user: AuthUser }>("/api/auth/me");
  },
  health() {
    return request<{
      status: string;
      telegramConfigured: boolean;
      architecture: string;
      botCount: number;
      importScheduled: boolean;
    }>("/api/health");
  },
  folders() {
    return request<{ folders: StorageFolder[] }>("/api/folders");
  },
  createFolder(name: string, parentId: string | null) {
    return request<{ folder: StorageFolder }>("/api/folders", {
      method: "POST",
      body: JSON.stringify({ name, parentId }),
    });
  },
  files() {
    return request<{ files: StoredFile[] }>("/api/files");
  },
  orphans() {
    return request<{ files: StoredFile[] }>("/api/files/orphans");
  },
  search(query: string) {
    return request<{ files: StoredFile[] }>(`/api/search?q=${encodeURIComponent(query)}`);
  },
  stats() {
    return request<DashboardStats>("/api/dashboard/stats");
  },
  upload(files: File[], folderId: string | null) {
    const form = new FormData();
    if (folderId) form.append("folderId", folderId);
    for (const file of files) form.append("files", file);
    return request<{ files: StoredFile[] }>("/api/files/upload", { method: "POST", body: form });
  },
  async download(file: StoredFile): Promise<void> {
    const headers = new Headers();
    const token = readToken();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    const response = await fetch(`${apiBase()}/api/files/${file.id}/download`, { headers });
    if (!response.ok) throw new Error(`Download failed (${response.status})`);
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = file.fileName;
    link.click();
    URL.revokeObjectURL(url);
  },
  file(fileId: string) {
    return request<{ file: StoredFile }>(`/api/files/${fileId}`);
  },
  move(fileId: string, folderId: string | null) {
    return request<{ file: StoredFile }>(`/api/files/${fileId}/move`, {
      method: "PATCH",
      body: JSON.stringify({ folderId }),
    });
  },
  remove(fileId: string) {
    return request<{ ok: boolean }>(`/api/files/${fileId}`, { method: "DELETE" });
  },
};

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let value = bytes / 1024;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value.toFixed(value >= 10 ? 0 : 1)} ${units[unit]}`;
}
