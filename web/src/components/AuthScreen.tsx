import { useState, type FormEvent } from "react"
import { HardDriveIcon } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { Spinner } from "@/components/ui/spinner"
import { AppearanceMenu } from "#/components/Appearance"
import { api } from "#/lib/api"
import { useDrive } from "#/lib/drive"
import { trigger } from "#/lib/haptics"

export function AuthScreen() {
  const { signIn, health } = useDrive()
  const signupsOpen = health?.signupsOpen !== false
  const [mode, setMode] = useState<"login" | "register">("login")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const email = String(form.get("email") || "")
    const password = String(form.get("password") || "")
    setBusy(true)
    setError(null)
    try {
      const session = mode === "login"
        ? await api.login(email, password)
        : await api.register(String(form.get("fullName") || ""), email, password)
      trigger("success")
      await signIn(session.token, session.user)
    } catch (reason) {
      trigger("error")
      setError(reason instanceof Error ? reason.message : "Sign-in failed")
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="flex items-center justify-between px-4 py-3 sm:px-6">
        <Logo />
        <AppearanceMenu />
      </header>
      <main className="flex flex-1 items-center justify-center px-4 pb-16">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle className="text-2xl">{mode === "login" ? "Sign in" : "Create your drive"}</CardTitle>
            <CardDescription>
              {mode === "login" ? "Pick up where you left off." : "Files are indexed here and stored in Telegram when a bot is set up."}
            </CardDescription>
          </CardHeader>
          <form onSubmit={(event) => void onSubmit(event)}>
            <CardContent>
              <FieldGroup>
                {mode === "register" && (
                  <Field>
                    <FieldLabel htmlFor="fullName">Name</FieldLabel>
                    <Input id="fullName" name="fullName" autoComplete="name" required />
                  </Field>
                )}
                <Field>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input id="email" name="email" type="email" autoComplete="email" required />
                </Field>
                <Field data-invalid={error ? true : undefined}>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    name="password"
                    type="password"
                    minLength={8}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                    aria-invalid={error ? true : undefined}
                    required
                  />
                  {error && <FieldError>{error}</FieldError>}
                </Field>
              </FieldGroup>
            </CardContent>
            <CardFooter className="mt-6 flex flex-col gap-3">
              <Button type="submit" size="lg" className="w-full" disabled={busy}>
                {busy && <Spinner data-icon="inline-start" />}
                {mode === "login" ? "Sign in" : "Create account"}
              </Button>
              {signupsOpen ? (
                <Button type="button" variant="link" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null) }}>
                  {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
                </Button>
              ) : (
                <p className="text-center text-sm text-muted-foreground">New accounts are off. Ask the drive's admin to let you in.</p>
              )}
            </CardFooter>
          </form>
        </Card>
      </main>
    </div>
  )
}

export function Logo() {
  return (
    <span className="flex items-center gap-2.5">
      <span className="flex size-9 items-center justify-center rounded-xl bg-primary text-primary-foreground">
        <HardDriveIcon className="size-5" />
      </span>
      <span className="font-heading text-xl font-semibold tracking-tight">Drive</span>
    </span>
  )
}
