import { useEffect, type ReactNode } from "react"
import { HeadContent, Outlet, Scripts, createRootRoute } from "@tanstack/react-router"
import { Skeleton } from "@/components/ui/skeleton"
import { Toaster } from "@/components/ui/sonner"
import { TooltipProvider } from "@/components/ui/tooltip"
import { AuthScreen } from "#/components/AuthScreen"
import { DriveProvider, useDrive } from "#/lib/drive"
import { installHaptics } from "#/lib/haptics"
import { BOOT } from "#/lib/theme"
import appCss from "../styles.css?url"

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "Drive" },
      { name: "theme-color", content: "#f6f1e9" },
    ],
    links: [{ rel: "stylesheet", href: appCss }],
  }),
  shellComponent: RootDocument,
  component: RootComponent,
})

function RootComponent() {
  useEffect(() => { installHaptics() }, [])
  return (
    <TooltipProvider>
      <DriveProvider>
        <Gate />
      </DriveProvider>
      <Toaster position="bottom-left" />
    </TooltipProvider>
  )
}

function Gate() {
  const { user, booting } = useDrive()
  if (booting) {
    return (
      <div className="flex min-h-dvh">
        <div className="hidden w-64 flex-col gap-4 p-4 md:flex">
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-12 w-24 rounded-2xl" />
          <Skeleton className="h-8 w-full rounded-full" />
          <Skeleton className="h-8 w-full rounded-full" />
        </div>
        <div className="flex flex-1 flex-col gap-4 p-4">
          <Skeleton className="h-11 max-w-3xl rounded-full" />
          <Skeleton className="flex-1 rounded-2xl" />
        </div>
      </div>
    )
  }
  if (!user) return <AuthScreen />
  return <Outlet />
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en" data-skin="taf" data-theme="light" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: BOOT }} />
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  )
}
