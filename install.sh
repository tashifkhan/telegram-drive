#!/usr/bin/env bash
# Telegram Drive installer.
#
#   curl -fsSL https://raw.githubusercontent.com/tashifkhan/telegram-drive/main/install.sh | bash
#   ./install.sh                 run from a checkout
#   ./install.sh --help          flags for unattended installs
#
# It asks a few questions, writes .env, builds the app, runs `tgdrive setup`
# for the admin account and Telegram, then starts the server.
set -euo pipefail

REPO_URL="${TGDRIVE_REPO:-https://github.com/tashifkhan/telegram-drive.git}"
BRANCH="${TGDRIVE_BRANCH:-main}"

MODE=""          # docker | source
DIR=""
PORT=""
BIND=""
ASSUME_YES=0
START=1
SERVICE=""       # source mode: systemd | background | none

# ── output ─────────────────────────────────────────────────────────────────

if [[ -t 1 && -z "${NO_COLOR:-}" ]]; then
  B=$'\e[1m'; D=$'\e[2m'; R=$'\e[31m'; G=$'\e[32m'; Y=$'\e[33m'; C=$'\e[36m'; N=$'\e[0m'
else
  B=""; D=""; R=""; G=""; Y=""; C=""; N=""
fi

say()  { printf '%s\n' "$*"; }
ok()   { printf '%s✓%s %s\n' "$G" "$N" "$*"; }
warn() { printf '%s!%s %s\n' "$Y" "$N" "$*" >&2; }
die()  { printf '%s✗%s %s\n' "$R" "$N" "$*" >&2; exit 1; }
step() { printf '\n%s%s%s\n' "$B" "$*" "$N"; }
run()  { printf '%s$ %s%s\n' "$D" "$*" "$N"; "$@"; }

# Prompts read the terminal, so `curl … | bash` still works.
TTY=/dev/tty
if [[ ! -r $TTY ]] || ! (exec <$TTY) 2>/dev/null; then TTY=""; fi

ask() { # ask VAR "Question" default
  local __var=$1 question=$2 default=${3:-} reply=""
  if [[ $ASSUME_YES == 1 || -z $TTY ]]; then printf -v "$__var" '%s' "$default"; return; fi
  printf '%s?%s %s %s[%s]%s ' "$C" "$N" "$question" "$D" "$default" "$N" >"$TTY"
  IFS= read -r reply <"$TTY" || true
  printf -v "$__var" '%s' "${reply:-$default}"
}

confirm() { # confirm "Question" y|n
  local question=$1 default=${2:-y} reply="" hint="Y/n"
  [[ $default == n ]] && hint="y/N"
  if [[ $ASSUME_YES == 1 || -z $TTY ]]; then [[ $default == y ]]; return; fi
  while true; do
    printf '%s?%s %s %s(%s)%s ' "$C" "$N" "$question" "$D" "$hint" "$N" >"$TTY"
    IFS= read -r reply <"$TTY" || true
    case "${reply:-$default}" in
      [Yy]*) return 0 ;;
      [Nn]*) return 1 ;;
    esac
  done
}

choose() { # choose VAR "Question" default_index "option" "option"...
  local __var=$1 question=$2 default=$3 reply="" i=1
  shift 3
  if [[ $ASSUME_YES == 1 || -z $TTY ]]; then printf -v "$__var" '%s' "$default"; return; fi
  printf '%s?%s %s\n' "$C" "$N" "$question" >"$TTY"
  for option in "$@"; do
    printf '  %s%d%s  %s\n' "$C" "$i" "$N" "$option" >"$TTY"
    i=$((i + 1))
  done
  while true; do
    printf '  %spick one [%s]%s ' "$D" "$default" "$N" >"$TTY"
    IFS= read -r reply <"$TTY" || true
    reply=${reply:-$default}
    if [[ $reply =~ ^[0-9]+$ ]] && ((reply >= 1 && reply <= $#)); then
      printf -v "$__var" '%s' "$reply"
      return
    fi
  done
}

have() { command -v "$1" >/dev/null 2>&1; }

usage() {
  cat <<EOF
${B}Telegram Drive installer${N}

Usage: install.sh [flags]

  --docker            run in Docker (default when Docker is installed)
  --source            run from source with uv and bun
  --dir PATH          where to put the app (default: this checkout, or ~/telegram-drive)
  --port PORT         port to serve on (default 8080)
  --local-only        only this machine can connect (binds 127.0.0.1)
  --no-start          set up but don't start the server
  -y, --yes           accept every default; no prompts
  -h, --help          show this

Unattended installs can pass the admin and Telegram answers as env vars:
  TGDRIVE_ADMIN_EMAIL  TGDRIVE_ADMIN_NAME  TGDRIVE_ADMIN_PASSWORD
  TGDRIVE_BOT_TOKEN    TGDRIVE_CHAT_ID
EOF
}

while [[ $# -gt 0 ]]; do
  case $1 in
    --docker) MODE=docker ;;
    --source) MODE=source ;;
    --dir) DIR=${2:?--dir needs a path}; shift ;;
    --port) PORT=${2:?--port needs a number}; shift ;;
    --local-only) BIND=127.0.0.1 ;;
    --no-start) START=0 ;;
    -y|--yes) ASSUME_YES=1 ;;
    -h|--help) usage; exit 0 ;;
    *) usage >&2; die "Unknown flag: $1" ;;
  esac
  shift
done

# ── helpers ────────────────────────────────────────────────────────────────

port_free() {
  if have lsof; then ! lsof -iTCP:"$1" -sTCP:LISTEN -n -P >/dev/null 2>&1
  elif have ss; then ! ss -ltn "sport = :$1" | grep -q LISTEN
  else ! (exec 3<>"/dev/tcp/127.0.0.1/$1") 2>/dev/null
  fi
}

compose() {
  if docker compose version >/dev/null 2>&1; then docker compose "$@"
  else docker-compose "$@"
  fi
}

docker_ready() {
  have docker || return 1
  docker info >/dev/null 2>&1 || return 2
  docker compose version >/dev/null 2>&1 || have docker-compose || return 3
}

# set_env KEY VALUE: update or append one line in .env.
set_env() {
  local key=$1 value=$2 file="$DIR/.env"
  touch "$file"
  if grep -q "^${key}=" "$file"; then
    local tmp
    tmp=$(mktemp)
    awk -v k="$key" -v v="$value" 'BEGIN{FS=OFS="="} $1==k{print k"="v; next} {print}' "$file" >"$tmp"
    mv "$tmp" "$file"
  else
    printf '%s=%s\n' "$key" "$value" >>"$file"
  fi
}

get_env() { [[ -f "$DIR/.env" ]] && sed -n "s/^$1=//p" "$DIR/.env" | tail -1 || true; }

wait_healthy() {
  local url="http://127.0.0.1:$PORT/api/health" i
  for i in $(seq 1 60); do
    if curl -fsS "$url" >/dev/null 2>&1; then return 0; fi
    sleep 1
  done
  return 1
}

addresses() {
  say "  ${B}http://localhost:$PORT${N}"
  [[ $BIND == 127.0.0.1 ]] && return
  local ip=""
  if have ipconfig && [[ $(uname) == Darwin ]]; then ip=$(ipconfig getifaddr en0 2>/dev/null || true)
  elif have hostname; then ip=$(hostname -I 2>/dev/null | awk '{print $1}' || true)
  fi
  [[ -n $ip ]] && say "  http://$ip:$PORT ${D}(local network)${N}"
  if have tailscale; then
    local ts
    ts=$(tailscale status --json 2>/dev/null | sed -n 's/.*"DNSName": *"\([^"]*\)\.".*/\1/p' | head -1 || true)
    [[ -n $ts ]] && say "  http://$ts:$PORT ${D}(tailnet)${N}"
  fi
}

# ── 1. where ───────────────────────────────────────────────────────────────

say ""
say "${B}Telegram Drive${N} ${D}self-host installer${N}"
say "${D}Files go to a private Telegram channel. The catalogue is one SQLite file.${N}"

HERE=""
if [[ -n ${BASH_SOURCE[0]:-} && -f ${BASH_SOURCE[0]} ]]; then
  HERE=$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)
fi

step "1. Where it lives"
if [[ -z $DIR && -n $HERE && -f "$HERE/Dockerfile" && -d "$HERE/backend" ]]; then
  DIR=$HERE
  ok "Using this checkout: $DIR"
else
  [[ -z $DIR ]] && ask DIR "Install into" "$HOME/telegram-drive"
  DIR=${DIR/#\~/$HOME}
  if [[ -f "$DIR/Dockerfile" && -d "$DIR/backend" ]]; then
    ok "Found an existing copy in $DIR"
    if [[ -d "$DIR/.git" ]] && confirm "Pull the latest code first?" y; then
      run git -C "$DIR" pull --ff-only || warn "Could not pull. Carrying on with what's there."
    fi
  else
    have git || die "git is needed to download the app. Install git and run this again."
    run git clone --depth 1 --branch "$BRANCH" "$REPO_URL" "$DIR"
  fi
fi
cd "$DIR"
[[ -f .env ]] && ok "Keeping your existing settings in .env"

# ── 2. how ─────────────────────────────────────────────────────────────────

step "2. How to run it"
[[ -z $MODE ]] && MODE=$(get_env TGDRIVE_MODE)
if [[ -z $MODE ]]; then
  status=0; docker_ready || status=$?
  if [[ $status == 0 ]]; then
    choose pick "Run it with" 1 "Docker ${D}(recommended, nothing else to install)${N}" \
      "From source ${D}(uses uv and bun on this machine)${N}"
    [[ $pick == 1 ]] && MODE=docker || MODE=source
  else
    case $status in
      1) warn "Docker isn't installed. Get it from https://docs.docker.com/get-docker/ for the easiest setup." ;;
      2) warn "Docker is installed but not running. Start Docker and run this again to use it." ;;
      3) warn "Docker Compose is missing. Install the compose plugin to use Docker." ;;
    esac
    if confirm "Run from source instead?" y; then MODE=source; else exit 1; fi
  fi
fi
if [[ $MODE == docker ]]; then
  docker_ready || die "Docker isn't ready. Start Docker, or run with --source."
  ok "Docker $(docker version --format '{{.Server.Version}}' 2>/dev/null)"
  # Colima and similar VMs only share the home folder with containers.
  if [[ $(docker context show 2>/dev/null) == colima* && $DIR != "$HOME"/* ]]; then
    warn "Colima only shares your home folder. Data in $DIR won't reach the container."
    confirm "Carry on anyway?" n || exit 1
  fi
fi

# ── 3. network ─────────────────────────────────────────────────────────────

step "3. Network"
[[ -z $PORT ]] && PORT=$(get_env PORT)
if [[ -z $PORT ]]; then
  PORT=8080
  while ! port_free "$PORT"; do PORT=$((PORT + 1)); done
  ask PORT "Port" "$PORT"
fi
[[ $PORT =~ ^[0-9]+$ ]] && ((PORT > 0 && PORT < 65536)) || die "Port must be a number from 1 to 65535."
if ! port_free "$PORT"; then
  running=0
  [[ $MODE == docker ]] && compose ps --status running -q 2>/dev/null | grep -q . && running=1
  [[ $running == 1 ]] || warn "Something is already listening on port $PORT."
fi
[[ -z $BIND ]] && BIND=$(get_env BIND)
if [[ -z $BIND ]]; then
  choose pick "Who can open it?" 1 "Any device on my network or tailnet" "Only this machine"
  [[ $pick == 1 ]] && BIND=0.0.0.0 || BIND=127.0.0.1
fi

mkdir -p data
set_env TGDRIVE_MODE "$MODE"
set_env PORT "$PORT"
set_env BIND "$BIND"
if [[ $MODE == docker ]]; then
  set_env DATA_DIR ./data
  set_env PUID "$(id -u)"
  set_env PGID "$(id -g)"
else
  set_env HOST "$BIND"
  set_env DATABASE_URL "sqlite:///$DIR/data/tgdrive.db"
  set_env WEB_DIR "$DIR/web/dist/client"
fi
ok "Wrote $DIR/.env"

# ── 4. build ───────────────────────────────────────────────────────────────

step "4. Build"
if [[ $MODE == docker ]]; then
  run compose build
else
  if ! have uv; then
    confirm "uv (Python package manager) is missing. Install it now from astral.sh?" y \
      || die "Install uv from https://docs.astral.sh/uv/ and run this again."
    curl -LsSf https://astral.sh/uv/install.sh | sh
    export PATH="$HOME/.local/bin:$HOME/.cargo/bin:$PATH"
  fi
  if ! have bun; then
    confirm "bun (JavaScript runtime) is missing. Install it now from bun.sh?" y \
      || die "Install bun from https://bun.sh and run this again."
    curl -fsSL https://bun.sh/install | bash
    export PATH="$HOME/.bun/bin:$PATH"
  fi
  (cd backend && run uv sync --frozen --no-dev)
  (cd web && run bun install --frozen-lockfile && run bun run build)
fi
ok "Built"

# ── 5. configure ───────────────────────────────────────────────────────────

tgdrive() {
  if [[ $MODE == docker ]]; then
    local tty_flag=()
    [[ -n $TTY && $ASSUME_YES == 0 ]] || tty_flag=(-T)
    compose run --rm ${tty_flag[@]+"${tty_flag[@]}"} -e TGDRIVE_ADMIN_EMAIL -e TGDRIVE_ADMIN_NAME \
      -e TGDRIVE_ADMIN_PASSWORD -e TGDRIVE_BOT_TOKEN -e TGDRIVE_CHAT_ID drive tgdrive "$@"
  else
    (cd backend && uv run --no-dev --env-file ../.env tgdrive "$@")
  fi
}

step "5. Admin account and Telegram"
if [[ $ASSUME_YES == 1 || -z $TTY ]]; then
  if [[ -n ${TGDRIVE_ADMIN_EMAIL:-} ]]; then
    tgdrive create-user "$TGDRIVE_ADMIN_EMAIL" --name "${TGDRIVE_ADMIN_NAME:-Admin}" \
      --password "${TGDRIVE_ADMIN_PASSWORD:?set TGDRIVE_ADMIN_PASSWORD}" --admin || true
  else
    warn "Skipped. The first account you register in the browser becomes admin."
  fi
else
  if [[ $MODE == docker ]]; then
    # Stop a running copy so it reads the new settings when it starts again.
    compose stop >/dev/null 2>&1 || true
  fi
  tgdrive setup <"$TTY"
fi

# ── 6. start ───────────────────────────────────────────────────────────────

step "6. Start"
if [[ $START == 0 ]]; then
  say "Not starting. Run ${C}./drive start${N} when you're ready."
elif [[ $MODE == docker ]]; then
  run compose up -d
else
  if [[ -z $SERVICE ]]; then
    if have systemctl && [[ $(uname) == Linux ]] && systemctl --user status >/dev/null 2>&1; then
      choose pick "Keep it running" 1 "As a systemd service ${D}(starts at boot)${N}" \
        "In the background until reboot" "Don't start it"
      case $pick in 1) SERVICE=systemd ;; 2) SERVICE=background ;; *) SERVICE=none ;; esac
    else
      choose pick "Keep it running" 1 "In the background until reboot" "Don't start it"
      [[ $pick == 1 ]] && SERVICE=background || SERVICE=none
    fi
  fi
  set_env TGDRIVE_SERVICE "$SERVICE"
  case $SERVICE in
    systemd)
      unit="$HOME/.config/systemd/user/telegram-drive.service"
      mkdir -p "$(dirname "$unit")"
      cat >"$unit" <<UNIT
[Unit]
Description=Telegram Drive
After=network-online.target

[Service]
WorkingDirectory=$DIR/backend
ExecStart=$(command -v uv) run --no-dev --env-file $DIR/.env telegram-drive
Restart=on-failure

[Install]
WantedBy=default.target
UNIT
      run systemctl --user daemon-reload
      run systemctl --user enable --now telegram-drive
      have loginctl && loginctl enable-linger "$USER" 2>/dev/null || true
      ;;
    background)
      "$DIR/drive" start
      ;;
    none) say "Run ${C}./drive start${N} when you're ready." ;;
  esac
fi

if [[ $START == 1 && $SERVICE != none ]]; then
  printf 'Waiting for the server'
  if wait_healthy; then
    printf '\n'
    ok "Running"
  else
    printf '\n'
    warn "It didn't answer within a minute. Check ${C}./drive logs${N}."
  fi
fi

# ── done ───────────────────────────────────────────────────────────────────

step "Done"
say "Open your drive:"
addresses
say ""
say "Manage it from ${C}$DIR${N}:"
say "  ${C}./drive status${N}     is it up, is Telegram connected"
say "  ${C}./drive logs${N}       follow the server log"
say "  ${C}./drive setup${N}      run these questions again"
say "  ${C}./drive update${N}     pull, rebuild, restart"
say "  ${C}./drive backup${N}     copy the database to a dated file"
say "  ${C}./drive help${N}       everything else"
say ""
say "${D}Everything in setup can also be changed later in the web app under Settings.${N}"
