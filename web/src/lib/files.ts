import {
  FileArchiveIcon,
  FileAudioIcon,
  FileCodeIcon,
  FileIcon,
  FileImageIcon,
  FileSpreadsheetIcon,
  FileTextIcon,
  FileVideoIcon,
  PresentationIcon,
  type LucideIcon,
} from "lucide-react"
import type { StoredFile } from "#/lib/api"

export type Kind = "image" | "video" | "audio" | "pdf" | "doc" | "sheet" | "slides" | "archive" | "code" | "other"

const EXT: Record<string, Kind> = {
  pdf: "pdf",
  doc: "doc", docx: "doc", txt: "doc", md: "doc", rtf: "doc", odt: "doc",
  xls: "sheet", xlsx: "sheet", csv: "sheet", ods: "sheet",
  ppt: "slides", pptx: "slides", key: "slides", odp: "slides",
  zip: "archive", rar: "archive", "7z": "archive", tar: "archive", gz: "archive",
  js: "code", ts: "code", tsx: "code", py: "code", json: "code", html: "code", css: "code", sh: "code", go: "code", rs: "code",
}

export function kindOf(file: Pick<StoredFile, "mimeType" | "fileName">): Kind {
  const mime = file.mimeType || ""
  if (mime.startsWith("image/")) return "image"
  if (mime.startsWith("video/")) return "video"
  if (mime.startsWith("audio/")) return "audio"
  if (mime === "application/pdf") return "pdf"
  const ext = file.fileName.split(".").pop()?.toLowerCase() ?? ""
  return EXT[ext] ?? "other"
}

export const KIND_META: Record<Kind, { icon: LucideIcon; label: string; tone: string }> = {
  image: { icon: FileImageIcon, label: "Image", tone: "text-kind-image" },
  video: { icon: FileVideoIcon, label: "Video", tone: "text-kind-video" },
  audio: { icon: FileAudioIcon, label: "Audio", tone: "text-kind-audio" },
  pdf: { icon: FileTextIcon, label: "PDF", tone: "text-kind-pdf" },
  doc: { icon: FileTextIcon, label: "Document", tone: "text-kind-doc" },
  sheet: { icon: FileSpreadsheetIcon, label: "Spreadsheet", tone: "text-kind-sheet" },
  slides: { icon: PresentationIcon, label: "Presentation", tone: "text-kind-slides" },
  archive: { icon: FileArchiveIcon, label: "Archive", tone: "text-muted-foreground" },
  code: { icon: FileCodeIcon, label: "Code", tone: "text-kind-code" },
  other: { icon: FileIcon, label: "File", tone: "text-muted-foreground" },
}

export const FILTERS = [
  { id: "all", label: "All" },
  { id: "image", label: "Images" },
  { id: "video", label: "Videos" },
  { id: "audio", label: "Audio" },
  { id: "doc", label: "Documents" },
  { id: "pdf", label: "PDFs" },
] as const
export type FilterId = (typeof FILTERS)[number]["id"]

export function matchesFilter(file: StoredFile, filter: FilterId) {
  if (filter === "all") return true
  const kind = kindOf(file)
  if (filter === "doc") return kind === "doc" || kind === "sheet" || kind === "slides"
  return kind === filter
}

export function canPreview(file: StoredFile) {
  const kind = kindOf(file)
  return kind === "image" || kind === "video" || kind === "audio" || kind === "pdf"
}

export function formatDate(iso: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ""
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
  }
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  })
}
