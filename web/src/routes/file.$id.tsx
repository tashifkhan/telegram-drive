import { useEffect, useState } from "react"
import { Link, createFileRoute, useRouter } from "@tanstack/react-router"
import { ArrowLeftIcon, DownloadIcon, FileWarningIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty"
import { Spinner } from "@/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip"
import { api, formatBytes, type StoredFile } from "#/lib/api"
import { useDrive } from "#/lib/drive"
import { KIND_META, kindOf } from "#/lib/files"
import { cn } from "@/lib/utils"

export const Route = createFileRoute("/file/$id")({ component: Preview })

function Preview() {
  const { id } = Route.useParams()
  const router = useRouter()
  const { download } = useDrive()
  const [file, setFile] = useState<StoredFile | null>(null)
  const [src, setSrc] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let live = true
    let objectUrl = ""
    setFile(null)
    setSrc(null)
    setError(null)
    api.file(id)
      .then(async (res) => {
        if (!live) return
        setFile(res.file)
        const kind = kindOf(res.file)
        if (!["image", "video", "audio", "pdf"].includes(kind)) return
        const blob = await api.blob(res.file.id)
        objectUrl = URL.createObjectURL(kind === "pdf" ? new Blob([blob], { type: "application/pdf" }) : blob)
        if (live) setSrc(objectUrl)
      })
      .catch((reason: unknown) => { if (live) setError(reason instanceof Error ? reason.message : "Could not open the file") })
    return () => {
      live = false
      if (objectUrl) URL.revokeObjectURL(objectUrl)
    }
  }, [id])

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") router.history.back() }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [router])

  const kind = file ? kindOf(file) : "other"
  const meta = KIND_META[kind]

  return (
    <div className="flex h-dvh flex-col bg-neutral-950 text-neutral-100 [&_[data-slot=empty-description]]:text-neutral-400">
      <header className="flex h-16 shrink-0 items-center gap-3 px-3 sm:px-4">
        <Tooltip>
          <TooltipTrigger render={<Button variant="ghost" size="icon-lg" className="hover:bg-white/10 hover:text-white" aria-label="Back" onClick={() => router.history.back()} />}>
            <ArrowLeftIcon />
          </TooltipTrigger>
          <TooltipContent>Back</TooltipContent>
        </Tooltip>
        <meta.icon className={cn("size-5 shrink-0", meta.tone)} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-medium">{file?.fileName ?? "Loading"}</span>
          {file && <span className="text-xs text-neutral-400">{formatBytes(file.sizeBytes)} · {meta.label}</span>}
        </div>
        <div className="ml-auto">
          {file && (
            <Tooltip>
              <TooltipTrigger render={<Button variant="ghost" size="icon-lg" className="hover:bg-white/10 hover:text-white" aria-label="Download" onClick={() => void download(file)} />}>
                <DownloadIcon />
              </TooltipTrigger>
              <TooltipContent>Download</TooltipContent>
            </Tooltip>
          )}
        </div>
      </header>
      <main className="flex min-h-0 flex-1 items-center justify-center p-4 pt-0 sm:p-8 sm:pt-0">
        {error ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><FileWarningIcon /></EmptyMedia>
              <EmptyTitle>Can't open this file</EmptyTitle>
              <EmptyDescription>{error}</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button variant="outline" nativeButton={false} render={<Link to="/" />}>Back to Drive</Button>
            </EmptyContent>
          </Empty>
        ) : !file || (!src && ["image", "video", "audio", "pdf"].includes(kind)) ? (
          <Spinner className="size-8" />
        ) : kind === "image" && src ? (
          <img src={src} alt={file.fileName} className="max-h-full max-w-full rounded-lg object-contain" />
        ) : kind === "video" && src ? (
          <video src={src} controls autoPlay className="max-h-full max-w-full rounded-lg" />
        ) : kind === "audio" && src ? (
          <div className="flex w-full max-w-md flex-col items-center gap-6">
            <meta.icon className={cn("size-24", meta.tone)} strokeWidth={1} />
            <audio src={src} controls autoPlay className="w-full" />
          </div>
        ) : kind === "pdf" && src ? (
          <iframe src={src} title={file.fileName} className="size-full max-w-5xl rounded-lg bg-white" />
        ) : (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon"><meta.icon /></EmptyMedia>
              <EmptyTitle>No preview for this file type</EmptyTitle>
              <EmptyDescription>Download it to open it on your device.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button onClick={() => void download(file)}>
                <DownloadIcon data-icon="inline-start" />
                Download
              </Button>
            </EmptyContent>
          </Empty>
        )}
      </main>
    </div>
  )
}
