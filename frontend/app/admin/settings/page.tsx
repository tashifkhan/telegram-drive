"use client";

import Link from "next/link";
import { FormEvent, useEffect, useState } from "react";
import { api, formatBytes, readToken, type AuthUser, type DashboardStats } from "@/lib/api";

type Health = {
  status: string;
  telegramConfigured: boolean;
  architecture: string;
  botCount: number;
  importScheduled: boolean;
};

export default function AdminSettings() {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!readToken()) return;
    api.me().then((res) => setUser(res.user)).catch(() => setUser(null));
    api.health().then(setHealth).catch(() => setHealth(null));
    api.stats().then(setStats).catch(() => setStats(null));
  }, []);

  async function onCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setNotice(null);
    try {
      await api.createFolder(String(form.get("name") || ""), null);
      setNotice("Folder created.");
      event.currentTarget.reset();
      const next = await api.stats();
      setStats(next);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not create the folder");
    }
  }

  if (!readToken()) {
    return (
      <main className="mx-auto max-w-lg px-6 py-16">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">Sign in from the drive first.</p>
        <Link href="/" className="mt-4 inline-block text-sm underline">Back to the drive</Link>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-6 py-10">
      <div className="mb-8 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-semibold">Settings</h1>
          <p className="text-sm text-muted-foreground">{user?.email || "Signed in"}</p>
        </div>
        <Link href="/" className="text-sm underline">Back to the drive</Link>
      </div>

      <section className="mb-6 rounded-md border p-4">
        <h2 className="text-sm font-semibold">This process</h2>
        <dl className="mt-3 grid gap-2 text-sm">
          <Row label="API" value={health?.status === "ok" ? "reachable" : "not reachable"} />
          <Row label="Stack" value={health?.architecture || "waiting"} />
          <Row label="Telegram" value={health?.telegramConfigured ? `${health.botCount} bot token${health.botCount === 1 ? "" : "s"}` : "local disk"} />
          <Row label="Daily import" value={health?.importScheduled ? "scheduled" : "off"} />
          <Row label="Indexed" value={stats ? `${stats.totalFiles} files, ${formatBytes(stats.totalBytes)}` : "waiting"} />
          <Row label="Orphans" value={stats ? String(stats.orphanCount) : "waiting"} />
        </dl>
      </section>

      <section className="rounded-md border p-4">
        <h2 className="text-sm font-semibold">New root folder</h2>
        <form onSubmit={(event) => void onCreate(event)} className="mt-3 flex gap-2">
          <input name="name" required placeholder="Folder name" className="flex-1 rounded-md border px-3 py-2 text-sm" />
          <button className="rounded-md bg-primary px-3 py-2 text-sm text-primary-foreground">Create</button>
        </form>
        {notice && <p className="mt-3 text-sm text-muted-foreground">{notice}</p>}
      </section>
    </main>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid grid-cols-[140px_1fr] gap-3">
      <dt className="text-muted-foreground">{label}</dt>
      <dd>{value}</dd>
    </div>
  );
}
