import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react"
import {
  BotIcon,
  CheckCircle2Icon,
  CircleAlertIcon,
  CloudUploadIcon,
  HardDriveIcon,
  KeyRoundIcon,
  PlayIcon,
  RadarIcon,
  RefreshCwIcon,
  SendIcon,
  ShieldAlertIcon,
  Trash2Icon,
  XCircleIcon,
} from "lucide-react"
import { toast } from "sonner"
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card"
import { Field, FieldContent, FieldDescription, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field"
import { Input } from "@/components/ui/input"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Separator } from "@/components/ui/separator"
import { Skeleton } from "@/components/ui/skeleton"
import { Spinner } from "@/components/ui/spinner"
import { Switch } from "@/components/ui/switch"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { api, type AdminState, type SettingSource, type SettingsPatch, type TelegramCheck } from "#/lib/api"
import { useDrive } from "#/lib/drive"
import { formatDate } from "#/lib/files"
import { trigger } from "#/lib/haptics"

/* ── shared state for the admin tabs ── */

export function useAdmin(enabled: boolean) {
  const { reloadHealth, refresh } = useDrive()
  const [state, setState] = useState<AdminState | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState<string | null>(null)

  useEffect(() => {
    if (!enabled) return
    api.admin.settings().then(setState).catch((reason: unknown) => setError(reason instanceof Error ? reason.message : "Could not load settings"))
  }, [enabled])

  // Runs one admin call, tracks which button is busy, and keeps the page in sync.
  const run = useCallback(async <T,>(key: string, call: () => Promise<T>, success?: string | ((result: T) => string)) => {
    setBusy(key)
    try {
      const result = await call()
      if (result && typeof result === "object" && "telegram" in result) setState(result as unknown as AdminState)
      if (success) toast.success(typeof success === "function" ? success(result) : success)
      trigger("success")
      void reloadHealth()
      void refresh().catch(() => {})
      return result
    } catch (reason) {
      trigger("error")
      toast.error(reason instanceof Error ? reason.message : "That didn't work")
      return null
    } finally {
      setBusy(null)
    }
  }, [reloadHealth, refresh])

  const save = useCallback((key: string, patch: SettingsPatch, success = "Saved") => run(key, () => api.admin.update(patch), success), [run])

  return { state, error, busy, run, save }
}

export type Admin = ReturnType<typeof useAdmin>

function SourceBadge({ source }: { source: SettingSource }) {
  if (source !== "env") return null
  return <Badge variant="outline">from .env</Badge>
}

function LoadingCard() {
  return (
    <Card>
      <CardHeader>
        <Skeleton className="h-5 w-40" />
        <Skeleton className="h-4 w-64" />
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <Skeleton className="h-9 w-full" />
        <Skeleton className="h-9 w-full" />
      </CardContent>
    </Card>
  )
}

export function AdminGate({ admin, children }: { admin: Admin; children: (state: AdminState) => ReactNode }) {
  if (admin.error) {
    return (
      <Alert variant="destructive">
        <CircleAlertIcon />
        <AlertTitle>Settings didn't load</AlertTitle>
        <AlertDescription>{admin.error}</AlertDescription>
      </Alert>
    )
  }
  if (!admin.state) return <LoadingCard />
  return <>{children(admin.state)}</>
}

/* ── Storage tab ── */

export function TelegramCard({ admin, state }: { admin: Admin; state: AdminState }) {
  const { telegram } = state
  const [token, setToken] = useState("")
  const [chatId, setChatId] = useState(telegram.storageChatId)
  const [check, setCheck] = useState<TelegramCheck | null>(null)
  const [chats, setChats] = useState<{ id: string; title: string; type: string }[] | null>(null)

  useEffect(() => { setChatId(telegram.storageChatId) }, [telegram.storageChatId])

  async function addBot(event: FormEvent) {
    event.preventDefault()
    const result = await admin.run("add-bot", () => api.admin.addBot(token.trim()), (res) => `Added @${res.bot.username}`)
    if (result) { setToken(""); setCheck(null) }
  }

  async function saveChat(event: FormEvent) {
    event.preventDefault()
    const result = await admin.save("chat", { storageChatId: chatId.trim() }, chatId.trim() ? "Storage chat saved" : "Storage chat cleared")
    if (result) setCheck(null)
  }

  async function runCheck() {
    const result = await admin.run("check", () => api.admin.check())
    if (result) {
      setCheck(result)
      if (result.ok) toast.success("Every bot can post to the chat")
    }
  }

  async function discover() {
    const result = await admin.run("discover", () => api.admin.discover())
    if (result) {
      setChats(result.chats)
      if (result.chats.length === 0) toast("No channels found yet. Add the bot to your channel as an admin, post anything there, then try again.")
    }
  }

  const needsBot = telegram.bots.length === 0
  const needsChat = !telegram.storageChatId

  return (
    <Card>
      <CardHeader>
        <CardTitle>Telegram storage</CardTitle>
        <CardDescription>File bytes go to a Telegram channel through a bot. The index stays on this machine.</CardDescription>
        <CardAction>
          {telegram.configured ? <Badge>Connected</Badge> : <Badge variant="secondary">Not connected</Badge>}
        </CardAction>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        {!telegram.configured && (
          <Alert>
            <BotIcon />
            <AlertTitle>Set up in three steps</AlertTitle>
            <AlertDescription>
              <ol className="mt-1 flex list-decimal flex-col gap-1 pl-4">
                <li className={needsBot ? undefined : "line-through opacity-60"}>
                  In Telegram, message <strong>@BotFather</strong>, send <code>/newbot</code>, and paste the token it gives you below.
                </li>
                <li>Create a private channel, open its admins, and add your bot with permission to post messages.</li>
                <li className={needsChat ? undefined : "line-through opacity-60"}>
                  Post anything in the channel, then press <strong>Find my channel</strong> to fill in the chat ID.
                </li>
              </ol>
              <p className="mt-2">Until then, uploads are kept on this machine's disk and can be moved to Telegram later.</p>
            </AlertDescription>
          </Alert>
        )}

        <FieldGroup>
          <Field>
            <FieldLabel className="flex items-center gap-2">
              Bots <SourceBadge source={telegram.source.bots} />
            </FieldLabel>
            {telegram.bots.length > 0 && (
              <div className="flex flex-col divide-y rounded-lg border">
                {telegram.bots.map((bot) => (
                  <div key={bot.id} className="flex items-center gap-3 px-3 py-2">
                    <BotIcon className="size-4 shrink-0 text-muted-foreground" />
                    <div className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{bot.username ? `@${bot.username}` : `Bot ${bot.id}`}</span>
                      <span className="truncate font-mono text-xs text-muted-foreground">{bot.hint}</span>
                    </div>
                    <RemoveBot id={bot.id} label={bot.username ? `@${bot.username}` : `bot ${bot.id}`} admin={admin} />
                  </div>
                ))}
              </div>
            )}
            <form onSubmit={(event) => void addBot(event)}>
              <InputGroup>
                <InputGroupAddon>
                  <KeyRoundIcon />
                </InputGroupAddon>
                <InputGroupInput
                  type="password"
                  autoComplete="off"
                  spellCheck={false}
                  value={token}
                  onChange={(event) => setToken(event.target.value)}
                  placeholder={telegram.bots.length ? "Add another bot token" : "Bot token from @BotFather"}
                  aria-label="Bot token"
                />
                <InputGroupAddon align="inline-end">
                  <InputGroupButton type="submit" variant="default" disabled={token.trim().length < 20 || admin.busy === "add-bot"}>
                    {admin.busy === "add-bot" && <Spinner data-icon="inline-start" />}
                    Add bot
                  </InputGroupButton>
                </InputGroupAddon>
              </InputGroup>
            </form>
            <FieldDescription>
              Telegram checks the token before it's saved. Only the bot ID and last four characters ever come back to the browser. More bots spread uploads when Telegram rate-limits one.
            </FieldDescription>
          </Field>

          <Field>
            <FieldLabel htmlFor="chat-id" className="flex items-center gap-2">
              Storage chat ID <SourceBadge source={telegram.source.chat} />
            </FieldLabel>
            <form onSubmit={(event) => void saveChat(event)} className="flex flex-wrap gap-2">
              <Input
                id="chat-id"
                className="min-w-48 flex-1 font-mono"
                value={chatId}
                onChange={(event) => setChatId(event.target.value)}
                placeholder="-1001234567890"
                spellCheck={false}
              />
              <Button type="button" variant="outline" disabled={needsBot || admin.busy === "discover"} onClick={() => void discover()}>
                {admin.busy === "discover" ? <Spinner data-icon="inline-start" /> : <RadarIcon data-icon="inline-start" />}
                Find my channel
              </Button>
              <Button type="submit" disabled={chatId.trim() === telegram.storageChatId || admin.busy === "chat"}>
                {admin.busy === "chat" && <Spinner data-icon="inline-start" />}
                Save
              </Button>
            </form>
            {chats && chats.length > 0 && (
              <div className="flex flex-col divide-y rounded-lg border">
                {chats.map((chat) => (
                  <button
                    key={chat.id}
                    type="button"
                    className="flex items-center gap-3 px-3 py-2 text-left hover:bg-muted"
                    onClick={() => { setChatId(chat.id); setChats(null) }}
                  >
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{chat.title}</span>
                    <Badge variant="secondary" className="capitalize">{chat.type}</Badge>
                    <span className="font-mono text-xs text-muted-foreground">{chat.id}</span>
                  </button>
                ))}
              </div>
            )}
            <FieldDescription>Channel IDs start with -100. A public channel can use its @name.</FieldDescription>
          </Field>
        </FieldGroup>

        {check && (
          <div className="flex flex-col gap-2">
            {check.bots.length === 0 && <p className="text-sm text-muted-foreground">No bots to check.</p>}
            {check.bots.map((bot) => (
              <div key={bot.id} className="flex items-start gap-3 rounded-lg border px-3 py-2.5 text-sm">
                {bot.ok ? <CheckCircle2Icon className="mt-0.5 size-4 shrink-0 text-kind-sheet" /> : <XCircleIcon className="mt-0.5 size-4 shrink-0 text-destructive" />}
                <div className="flex min-w-0 flex-col gap-0.5">
                  <span className="font-medium">{bot.bot ? `@${bot.bot.username}` : bot.hint}</span>
                  <span className="text-muted-foreground">
                    {bot.ok ? `Can post to ${bot.chat?.title ?? "the chat"} as ${bot.chat?.status}.` : bot.error}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button variant="outline" disabled={needsBot || admin.busy === "check"} onClick={() => void runCheck()}>
          {admin.busy === "check" ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
          Check connection
        </Button>
        <Button
          variant="outline"
          disabled={!telegram.configured || admin.busy === "probe"}
          onClick={() => void admin.run("probe", () => api.admin.testUpload(), "Test file posted and deleted. Uploads will work.")}
        >
          {admin.busy === "probe" ? <Spinner data-icon="inline-start" /> : <SendIcon data-icon="inline-start" />}
          Send a test file
        </Button>
      </CardFooter>
    </Card>
  )
}

function RemoveBot({ id, label, admin }: { id: string; label: string; admin: Admin }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Remove ${label}`} />}>
        <Trash2Icon />
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {label}?</AlertDialogTitle>
          <AlertDialogDescription>
            Files it already uploaded stay in the channel, and any other bot in that channel can still read them. With no bots left, new uploads stay on this machine.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={() => void admin.run("remove-bot", () => api.admin.removeBot(id), `Removed ${label}`)}>
            Remove
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function QueueCard({ admin, state }: { admin: Admin; state: AdminState }) {
  const { queue, limits, telegram } = state
  const [maxMb, setMaxMb] = useState(String(limits.maxUploadMb))
  useEffect(() => { setMaxMb(String(limits.maxUploadMb)) }, [limits.maxUploadMb])
  const parsed = Number.parseInt(maxMb, 10)
  const stats = [
    { label: "On this disk", value: queue.local, icon: HardDriveIcon },
    { label: "Waiting", value: queue.queued + queue.running, icon: CloudUploadIcon },
    { label: "Failed", value: queue.error, icon: XCircleIcon },
  ]

  return (
    <Card>
      <CardHeader>
        <CardTitle>Uploads</CardTitle>
        <CardDescription>Uploads finish in the background. The file shows up right away and moves to Telegram a moment later.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-6">
        <div className="grid grid-cols-3 gap-3">
          {stats.map((stat) => (
            <div key={stat.label} className="flex flex-col gap-1 rounded-lg border px-3 py-2.5">
              <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                <stat.icon className="size-3.5" />
                {stat.label}
              </span>
              <span className="text-2xl font-medium tabular-nums">{stat.value}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            disabled={!telegram.configured || queue.local === 0 || admin.busy === "send-local"}
            onClick={() => void admin.run("send-local", () => api.admin.sendLocal(), (res) => `Queued ${res.queued} ${res.queued === 1 ? "file" : "files"} for Telegram`)}
          >
            {admin.busy === "send-local" ? <Spinner data-icon="inline-start" /> : <CloudUploadIcon data-icon="inline-start" />}
            Move {queue.local} local {queue.local === 1 ? "file" : "files"} to Telegram
          </Button>
          <Button
            variant="outline"
            disabled={queue.error === 0 || admin.busy === "retry"}
            onClick={() => void admin.run("retry", () => api.admin.retry(), (res) => `Retrying ${res.queued}`)}
          >
            {admin.busy === "retry" ? <Spinner data-icon="inline-start" /> : <RefreshCwIcon data-icon="inline-start" />}
            Retry failed
          </Button>
        </div>
        {!telegram.configured && queue.local > 0 && (
          <p className="-mt-3 text-sm text-muted-foreground">Connect Telegram above to move these files off this machine.</p>
        )}
        <Separator />
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => { event.preventDefault(); void admin.save("max-upload", { maxUploadMb: parsed }, `Upload limit is ${parsed} MB`) }}
        >
          <FieldLabel htmlFor="max-upload">Largest file you can upload</FieldLabel>
          <div className="flex gap-2">
            <InputGroup className="w-40">
              <InputGroupInput id="max-upload" type="number" min={1} max={2000} value={maxMb} onChange={(event) => setMaxMb(event.target.value)} />
              <InputGroupAddon align="inline-end">MB</InputGroupAddon>
            </InputGroup>
            <Button type="submit" variant="outline" disabled={!(parsed >= 1 && parsed <= 2000) || parsed === limits.maxUploadMb || admin.busy === "max-upload"}>
              Save
            </Button>
          </div>
          <FieldDescription>
            A Telegram bot can upload at most {limits.telegramLimitMb} MB per file, so larger files are refused while Telegram is connected.
          </FieldDescription>
        </form>
      </CardContent>
    </Card>
  )
}

/* ── Import tab ── */

const SCHEDULES = [
  { value: "", label: "Off" },
  { value: "0 * * * *", label: "Every hour" },
  { value: "0 */6 * * *", label: "Every 6 hours" },
  { value: "10 4 * * *", label: "Every day at 04:10" },
  { value: "10 4 * * 1", label: "Every Monday at 04:10" },
  { value: "custom", label: "Custom cron" },
]

export function ImportCard({ admin, state }: { admin: Admin; state: AdminState }) {
  const current = state.import.schedule
  const preset = SCHEDULES.some((item) => item.value === current && item.value !== "custom") ? current : "custom"
  const [choice, setChoice] = useState(preset)
  const [cron, setCron] = useState(current)
  const [owner, setOwner] = useState(state.import.ownerEmail)

  useEffect(() => { setChoice(preset); setCron(current) }, [current, preset])
  useEffect(() => { setOwner(state.import.ownerEmail) }, [state.import.ownerEmail])

  const schedule = choice === "custom" ? cron.trim() : choice
  const dirty = schedule !== current || owner !== state.import.ownerEmail
  const owners = state.users.map((user) => ({ value: user.email, label: `${user.fullName} (${user.email})` }))

  return (
    <Card>
      <CardHeader>
        <CardTitle>Channel import</CardTitle>
        <CardDescription>
          Files posted straight into the storage channel, from your phone for example, get added to one account's drive under Unsorted.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <FieldGroup>
          <Field>
            <FieldLabel>Check the channel</FieldLabel>
            <Select items={SCHEDULES} value={choice} onValueChange={(value) => setChoice(String(value ?? ""))}>
              <SelectTrigger className="w-full sm:w-72">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {SCHEDULES.map((item) => (
                    <SelectItem key={item.value || "off"} value={item.value}>{item.label}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
            {choice === "custom" && (
              <Input className="font-mono sm:w-72" value={cron} onChange={(event) => setCron(event.target.value)} placeholder="minute hour day month weekday" spellCheck={false} />
            )}
            <FieldDescription>
              {state.import.nextRun ? `Next run ${new Date(state.import.nextRun).toLocaleString()}.` : "Not scheduled. You can still run it by hand."}
            </FieldDescription>
          </Field>
          <Field>
            <FieldLabel>Add imported files to</FieldLabel>
            <Select items={owners} value={owner || null} onValueChange={(value) => setOwner(String(value ?? ""))}>
              <SelectTrigger className="w-full sm:w-96">
                <SelectValue placeholder="Pick an account" />
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {owners.map((item) => (
                    <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>
          </Field>
        </FieldGroup>
      </CardContent>
      <CardFooter className="flex flex-wrap gap-2">
        <Button
          disabled={!dirty || admin.busy === "import-save"}
          onClick={() => void admin.save("import-save", { importSchedule: schedule, importOwnerEmail: owner }, schedule ? "Import scheduled" : "Import saved, schedule off")}
        >
          {admin.busy === "import-save" && <Spinner data-icon="inline-start" />}
          Save
        </Button>
        <Button
          variant="outline"
          disabled={!state.telegram.configured || !state.import.ownerEmail || admin.busy === "import-run"}
          onClick={() =>
            void admin.run("import-run", () => api.admin.runImport(), (res) =>
              res.result.status === "ok" ? `Imported ${res.result.added}, skipped ${res.result.skipped} already in the drive` : `Import failed: ${res.result.detail}`,
            )
          }
        >
          {admin.busy === "import-run" ? <Spinner data-icon="inline-start" /> : <PlayIcon data-icon="inline-start" />}
          Run now
        </Button>
      </CardFooter>
      {state.import.runs.length > 0 && (
        <CardContent className="border-t pt-4">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>When</TableHead>
                <TableHead>Result</TableHead>
                <TableHead className="hidden sm:table-cell">Detail</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.import.runs.map((run) => (
                <TableRow key={run.id}>
                  <TableCell className="text-muted-foreground">{formatDate(run.startedAt)}</TableCell>
                  <TableCell>
                    <Badge variant={run.status === "ok" ? "secondary" : run.status === "error" ? "destructive" : "outline"}>{run.status}</Badge>
                  </TableCell>
                  <TableCell className="hidden max-w-0 truncate text-muted-foreground sm:table-cell">{run.detail}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      )}
    </Card>
  )
}

/* ── Access tab ── */

const SESSION_LENGTHS = [
  { value: "24", label: "1 day" },
  { value: "168", label: "7 days" },
  { value: "720", label: "30 days" },
  { value: "2160", label: "90 days" },
]

export function AccessCard({ admin, state }: { admin: Admin; state: AdminState }) {
  const { user, replaceToken } = useDrive()
  const { security } = state
  const sessionValue = String(security.sessionHours)
  const sessionItems = SESSION_LENGTHS.some((item) => item.value === sessionValue)
    ? SESSION_LENGTHS
    : [...SESSION_LENGTHS, { value: sessionValue, label: `${security.sessionHours} hours` }]

  async function rotate() {
    const result = await admin.run("rotate", () => api.admin.rotate(), "Everyone else is signed out")
    if (result) replaceToken(result.token)
  }

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>Sign-in</CardTitle>
          <CardDescription>Who can make an account, and how long a sign-in lasts.</CardDescription>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Allow new accounts</FieldTitle>
                <FieldDescription>Turn this off once everyone who should have an account has one.</FieldDescription>
              </FieldContent>
              <Switch
                checked={security.allowSignups}
                disabled={admin.busy === "signups"}
                onCheckedChange={(checked) => void admin.save("signups", { allowSignups: checked }, checked ? "New accounts allowed" : "New accounts turned off")}
                aria-label="Allow new accounts"
              />
            </Field>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Stay signed in for</FieldTitle>
                <FieldDescription>Applies to the next sign-in.</FieldDescription>
              </FieldContent>
              <Select items={sessionItems} value={sessionValue} onValueChange={(value) => void admin.save("session", { sessionHours: Number(value) }, "Session length saved")}>
                <SelectTrigger className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    {sessionItems.map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.label}</SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field orientation="horizontal">
              <FieldContent>
                <FieldTitle>Sign everyone out</FieldTitle>
                <FieldDescription>
                  {security.secretSource === "env"
                    ? "The signing key comes from SECRET_KEY in .env. Change it there and restart to sign everyone out."
                    : "Makes a new signing key. Every other browser has to sign in again. You stay signed in here."}
                </FieldDescription>
              </FieldContent>
              <AlertDialog>
                <AlertDialogTrigger render={<Button variant="outline" disabled={security.secretSource === "env" || admin.busy === "rotate"} />}>
                  <ShieldAlertIcon data-icon="inline-start" />
                  Sign out all
                </AlertDialogTrigger>
                <AlertDialogContent>
                  <AlertDialogHeader>
                    <AlertDialogTitle>Sign everyone else out?</AlertDialogTitle>
                    <AlertDialogDescription>Use this if a device was lost or a password leaked. Nobody loses files.</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction variant="destructive" onClick={() => void rotate()}>Sign them out</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            </Field>
          </FieldGroup>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Accounts</CardTitle>
          <CardDescription>Admins can change everything on this page. Everyone else only sees their own drive.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead className="hidden sm:table-cell">Files</TableHead>
                <TableHead className="hidden md:table-cell">Joined</TableHead>
                <TableHead className="w-20 text-right">Admin</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {state.users.map((account) => (
                <TableRow key={account.id}>
                  <TableCell className="max-w-0">
                    <div className="flex flex-col">
                      <span className="truncate font-medium">
                        {account.fullName}
                        {account.id === user?.id && <span className="font-normal text-muted-foreground"> (you)</span>}
                      </span>
                      <span className="truncate text-xs text-muted-foreground">{account.email}</span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden tabular-nums sm:table-cell">{account.fileCount}</TableCell>
                  <TableCell className="hidden text-muted-foreground md:table-cell">{formatDate(account.createdAt)}</TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={account.isAdmin}
                      disabled={account.id === user?.id || admin.busy === `admin-${account.id}`}
                      onCheckedChange={(checked) =>
                        void admin.run(`admin-${account.id}`, () => api.admin.setAdmin(account.id, checked), checked ? `${account.fullName} is an admin` : `${account.fullName} is no longer an admin`)
                      }
                      aria-label={`Admin access for ${account.email}`}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </>
  )
}
