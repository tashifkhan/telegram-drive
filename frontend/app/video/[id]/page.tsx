"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, apiBase, formatBytes, readToken, type StoredFile } from "@/lib/api";

export default function VideoPlayer() {
  const params = useParams<{ id: string }>();
  const [file, setFile] = useState<StoredFile | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [src, setSrc] = useState<string | null>(null);

  useEffect(() => {
    if (!readToken() || !params.id) return;
    api.file(params.id)
      .then((res) => setFile(res.file))
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "File not found"));
  }, [params.id]);

  useEffect(() => {
    if (!file) return;
    const token = readToken();
    const headers = new Headers();
    if (token) headers.set("Authorization", `Bearer ${token}`);
    let objectUrl = "";
    fetch(`${apiBase()}/api/files/${file.id}/download?inline=1`, { headers })
      .then(async (response) => {
        if (!response.ok) throw new Error(`Playback failed (${response.status})`);
        const blob = await response.blob();
        objectUrl = URL.createObjectURL(blob);
        setSrc(objectUrl);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Playback failed"));
    return () => {
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [file]);

  return (
    <main className="mx-auto max-w-4xl px-6 py-8">
      <Link href="/" className="text-sm underline">Back to the drive</Link>
      {error && <p className="mt-6 text-sm text-destructive">{error}</p>}
      {file && (
        <>
          <h1 className="mt-4 text-2xl font-semibold">{file.fileName}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {formatBytes(file.sizeBytes)} · {file.mimeType} · {file.storageMode}
          </p>
          <div className="mt-6 overflow-hidden rounded-md bg-black">
            {src && file.mimeType.startsWith("audio/") ? (
              <audio src={src} controls className="w-full" />
            ) : src ? (
              <video src={src} controls className="aspect-video w-full" />
            ) : (
              <p className="p-8 text-sm text-white">Loading the file through the API.</p>
            )}
          </div>
        </>
      )}
    </main>
  );
}
