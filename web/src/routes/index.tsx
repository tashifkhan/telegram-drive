import { createFileRoute } from "@tanstack/react-router"
import { AppShell, type DriveView } from "#/components/AppShell"
import { DrivePage } from "#/components/DrivePage"

interface DriveSearch {
  view?: Exclude<DriveView, "drive">
  folder?: string
  q?: string
}

const VIEWS = ["recent", "media", "unsorted"] as const

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): DriveSearch => ({
    view: VIEWS.find((view) => view === search.view),
    folder: typeof search.folder === "string" && search.folder ? search.folder : undefined,
    q: typeof search.q === "string" && search.q.trim() ? search.q : undefined,
  }),
  component: Index,
})

function Index() {
  const search = Route.useSearch()
  return (
    <AppShell>
      <DrivePage view={search.view ?? "drive"} folderId={search.view ? null : search.folder ?? null} query={search.q ?? ""} />
    </AppShell>
  )
}
