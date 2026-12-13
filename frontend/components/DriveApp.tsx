"use client";

import Link from "next/link";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Download,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import {
  api,
  formatBytes,
  readToken,
  writeToken,
  type AuthUser,
  type DashboardStats,
  type StorageFolder,
  type StoredFile,
} from "@/lib/api";

type Tab = "files" | "orphans";

export function DriveApp() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [booting, setBooting] = useState(true);
  const [tab, setTab] = useState<Tab>("files");
  const [folderId, setFolderId] = useState<string | null>(null);
  const [folders, setFolders] = useState<StorageFolder[]>([]);
  const [files, setFiles] = useState<StoredFile[]>([]);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [query, setQuery] = useState("");
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [architecture, setArchitecture] = useState("");

  const refresh = useCallback(async () => {
    const [folderRes, fileRes, statRes, health] = await Promise.all([
      api.folders(),
      api.files(),
      api.stats(),
      api.health(),
    ]);
    setFolders(folderRes.folders);
    setFiles(fileRes.files);
    setStats(statRes);
    setArchitecture(health.architecture);
  }, []);

  useEffect(() => {
    if (!readToken()) {
      setBooting(false);
      return;
    }
    api.me()
      .then((res) => {
        setUser(res.user);
        return refresh();
      })
      .catch(() => writeToken(null))
      .finally(() => setBooting(false));
  }, [refresh]);

  const crumbs = useMemo(() => {
    const chain: StorageFolder[] = [];
    let cursor = folderId;
    while (cursor) {
      const folder = folders.find((item) => item.id === cursor);
      if (!folder) break;
      chain.unshift(folder);
      cursor = folder.parentId;
    }
    return chain;
  }, [folderId, folders]);

  const visibleFolders = folders.filter((folder) => folder.parentId === folderId);
  const visibleFiles = files.filter((file) =>
    tab === "orphans" ? file.isOrphan : file.folderId === folderId && !file.isOrphan,
  );

  async function onAuth(event: FormEvent<HTMLFormElement>, mode: "login" | "register") {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setBusy(true);
    setNotice(null);
    try {
      const email = String(form.get("email") || "");
      const password = String(form.get("password") || "");
      const session =
        mode === "login"
          ? await api.login(email, password)
          : await api.register(String(form.get("fullName") || ""), email, password);
      writeToken(session.token);
      setUser(session.user);
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Sign-in failed");
    } finally {
      setBusy(false);
    }
  }

  async function onUpload(list: FileList | null) {
    if (!list || list.length === 0) return;
    setBusy(true);
    setNotice(null);
    try {
      const result = await api.upload(Array.from(list), folderId);
      const reused = result.files.filter((file) => file.duplicateOf).length;
      setNotice(reused ? `${reused} file${reused === 1 ? "" : "s"} already stored, so the existing copy was kept.` : "Upload finished.");
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Upload failed");
    } finally {
      setBusy(false);
    }
  }

  async function onCreateFolder() {
    const name = window.prompt("Folder name");
    if (!name) return;
    setBusy(true);
    try {
      await api.createFolder(name, folderId);
      await refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not create the folder");
    } finally {
      setBusy(false);
    }
  }

  async function onSearch(event: FormEvent) {
    event.preventDefault();
    if (!query.trim()) {
      await refresh();
      return;
    }
    const result = await api.search(query.trim());
    setFiles(result.files);
    setTab("files");
    setFolderId(null);
  }

  if (booting) {
    return (
      <div className="flex min-h-screen items-center justify-center text-muted-foreground">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  if (!user) {
    return <AuthGate busy={busy} notice={notice} onAuth={onAuth} />;
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="flex items-center gap-4 border-b px-6 py-4">
        <div>
          <div className="text-lg font-semibold">Telegram Drive</div>
          <div className="text-xs text-muted-foreground">{architecture || "loading"}</div>
        </div>
        <form onSubmit={onSearch} className="ml-auto flex max-w-md flex-1 items-center gap-2">
          <Search size={16} className="text-muted-foreground" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search your files"
            className="w-full rounded-md border bg-card px-3 py-2 text-sm outline-none"
          />
        </form>
        <Link href="/admin/settings" className="text-sm underline">Settings</Link>
        <span className="text-sm text-muted-foreground">{user.email}</span>
        <button
          className="text-sm underline"
          onClick={() => {
            writeToken(null);
            setUser(null);
          }}
        >
          Log out
        </button>
      </header>

      <div className="grid min-h-[calc(100vh-73px)] grid-cols-[240px_1fr]">
        <aside className="border-r p-4">
          <button
            onClick={() => {
              setTab("files");
              setFolderId(null);
            }}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
          >
            <HardDrive size={16} /> My files
          </button>
          <button
            onClick={() => setTab("orphans")}
            className="flex w-full items-center gap-2 rounded-md px-3 py-2 text-left text-sm hover:bg-muted"
          >
            <AlertTriangle size={16} /> Orphans
            <span className="ml-auto text-xs">{stats?.orphanCount ?? 0}</span>
          </button>
          <div className="mt-6 rounded-md border p-3 text-xs text-muted-foreground">
            <div>{stats ? formatBytes(stats.totalBytes) : "0 B"} indexed</div>
            <div>{stats?.totalFiles ?? 0} files</div>
            <div>{stats?.folderCount ?? 0} folders</div>
          </div>
        </aside>

        <main className="p-6">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <button className="text-sm underline" onClick={() => setFolderId(null)}>
              Root
            </button>
            {crumbs.map((crumb) => (
              <button key={crumb.id} className="text-sm underline" onClick={() => setFolderId(crumb.id)}>
                / {crumb.name}
              </button>
            ))}
            <div className="ml-auto flex gap-2">
              <button onClick={onCreateFolder} className="inline-flex items-center gap-1 rounded-md border px-3 py-2 text-sm">
                <FolderPlus size={14} /> Folder
              </button>
              <label className="inline-flex cursor-pointer items-center gap-1 rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">
                <Upload size={14} /> Upload
                <input
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(event) => {
                    void onUpload(event.target.files);
                    event.target.value = "";
                  }}
                />
              </label>
            </div>
          </div>
          {notice && <p className="mb-4 text-sm text-muted-foreground">{notice}</p>}
          {busy && <p className="mb-4 text-sm">Working…</p>}

          {tab === "files" && (
            <div className="mb-6 grid grid-cols-2 gap-3 md:grid-cols-4">
              {visibleFolders.map((folder) => (
                <button
                  key={folder.id}
                  onClick={() => setFolderId(folder.id)}
                  className="flex items-center gap-2 rounded-md border bg-card px-3 py-3 text-left text-sm"
                >
                  <Folder size={16} /> {folder.name}
                </button>
              ))}
            </div>
          )}

          <div className="overflow-hidden rounded-md border">
            {visibleFiles.length === 0 ? (
              <p className="p-6 text-sm text-muted-foreground">Nothing in this folder.</p>
            ) : (
              visibleFiles.map((file) => (
                <div key={file.id} className="flex items-center gap-3 border-b px-4 py-3 text-sm last:border-b-0">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{file.fileName}</div>
                    <div className="text-xs text-muted-foreground">
                      {formatBytes(file.sizeBytes)} · {file.category} · {file.storageMode}
                      {file.uploadStatus !== "stored" ? ` · ${file.uploadStatus}` : ""}
                    </div>
                  </div>
                  {file.isOrphan && (
                    <select
                      className="max-w-36 rounded-md border bg-card px-2 py-1 text-xs"
                      defaultValue=""
                      onChange={(event) => {
                        const folderId = event.target.value;
                        if (!folderId) return;
                        void api.move(file.id, folderId).then(refresh);
                      }}
                    >
                      <option value="">File into…</option>
                      {folders.map((folder) => (
                        <option key={folder.id} value={folder.id}>
                          {folder.name}
                        </option>
                      ))}
                    </select>
                  )}
                  {file.mimeType.startsWith("video/") || file.mimeType.startsWith("audio/") ? (
                    <Link href={`/video/${file.id}`} className="rounded-md border px-2 py-1 text-xs">
                      Play
                    </Link>
                  ) : null}
                  <button onClick={() => void api.download(file)} className="rounded-md border p-2" title="Download">
                    <Download size={14} />
                  </button>
                  <button
                    onClick={() => {
                      void api.remove(file.id).then(refresh);
                    }}
                    className="rounded-md border p-2"
                    title="Delete"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

function AuthGate({
  busy,
  notice,
  onAuth,
}: {
  busy: boolean;
  notice: string | null;
  onAuth: (event: FormEvent<HTMLFormElement>, mode: "login" | "register") => Promise<void>;
}) {
  const [mode, setMode] = useState<"login" | "register">("login");
  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-6">
      <h1 className="text-2xl font-semibold">Telegram Drive</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Files go to Telegram when bot tokens are configured. The index is SQLite on this machine.
      </p>
      <form
        className="mt-6 space-y-3"
        onSubmit={(event) => void onAuth(event, mode)}
      >
        {mode === "register" && (
          <input name="fullName" required placeholder="Full name" className="w-full rounded-md border px-3 py-2" />
        )}
        <input name="email" type="email" required placeholder="Email" className="w-full rounded-md border px-3 py-2" />
        <input name="password" type="password" required minLength={8} placeholder="Password" className="w-full rounded-md border px-3 py-2" />
        {notice && <p className="text-sm text-destructive">{notice}</p>}
        <button disabled={busy} className="w-full rounded-md bg-primary px-3 py-2 text-primary-foreground">
          {mode === "login" ? "Log in" : "Create account"}
        </button>
      </form>
      <button className="mt-4 text-sm underline" onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? "Need an account?" : "Already have an account?"}
      </button>
    </div>
  );
}
