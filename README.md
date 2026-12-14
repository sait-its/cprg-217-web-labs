# unkernel-lab

A browser-based Linux lab environment for learning **Python** and **Bash** for **CPRG217 Scripting**. The landing page opens five activities: Python File Processing (1), Project Workspace Builder (2), Linux System Information Collector (3), Scheduled System Reporting (7), and Broken Automation Rescue (8). Each activity has a direct link (for example, `?lab=act7`) and its own folder in the shared student home directory.

It boots a real **Linux 7.x kernel** and **Debian 13 (trixie) `aarch64`** userland entirely inside the student's browser tab using WebAssembly ([`pithings/unkernel`](https://github.com/pithings/unkernel)) and renders the interactive terminal with [`coder/ghostty-web`](https://github.com/coder/ghostty-web). No backend containers, VMs, or per-student server compute are required.

---

## Features

- **Real Linux in the browser (~350–700 ms boot):** Debian 13 (trixie) `arm64` with `bash 5.2`, `grep 3.11`, `tree 2.2`, `cron`, `Python 3.15.3`, `nano 8.4`, and Vim (`scripts/vimrc` + `EDITOR=nano`), plus simulated CPU info for Activity 3.
- **Ghostty WASM terminal (`ghostty-web`):** Crisp `<canvas>` rendering, full ANSI color & Unicode box-drawing support, light/dark theme toggle, independent guide and terminal font size controls (`A⌄` / `A⌃`, persisted in `localStorage`), clean alt-screen buffer reset across VM restarts, and dynamic PTY resize (`SIGWINCH`).
- **Split-pane interactive lab guide:** Tabbed instructions per activity (`Overview`, `Part 1`–`Part 5`, `Check & Submit`), clickable command chips (`.cmd-chip`) that run directly in the live terminal, copy buttons (`.copy-btn`) for crontab/code snippets, script download buttons, and a draggable divider clamped between `1/3` and `1/2` of the viewport width.
- **In-browser auto-graders (`vm.exec`):** All five activities include automated behavioral checks inside the running VM:
  - **Activity 1 (`src/lab-act1.js`):** Hash output, missing-folder and file-not-folder validation, `--dedupe` duplicate detection, and read-only `evidence/` integrity.
  - **Activity 2 (`src/lab-act2.js`):** Argument handling, loop-created subfolders, spaces in paths, personalized `README.txt`, and existing-workspace protection (`exit 1`).
  - **Activity 3 (`src/lab-act3.js`):** System information collection, formatting, and output validation in `~/act3/linux-sys-info.sh`.
  - **Activity 7 (`src/lab-act7.js`):** Single-process behavioral grader checking directory-independent execution under a stripped cron environment, `mkdir -p` safeguard, `stderr` error handling & `cron.log` redirection, top-of-minute (`:00`–`:05`) scheduled `cron` runs across ≥2 distinct minutes, planted failure diagnosis & recovery, and `crontab -l` entries (including the commented 8:00 a.m. daily schedule).
  - **Activity 8 (`src/lab-act8.js`):** Runs `test_rescue.py` inside `~/act8` covering secret redaction, JSON error handling, validation gates, overwrite protection, and exit codes.
- **Background VM pre-boot & instant lab switching:** The landing page pre-boots the Linux VM and `ghostty-web` WASM runtime in the background. Switching between the catalog and activities (including **"All labs"** and browser Back/Forward) uses client-side `history.pushState`/`popstate` routing to keep the VM alive and switch only the PTY working directory (`cwd`) instead of reloading the page or tearing down WASM/OPFS workers.
- **Persistent workspace, single-tab lock & safe resets:** Student edits persist across reloads in an OPFS-backed `ext4` overlay disk (with automatic one-way migration from legacy IndexedDB disks and graceful IndexedDB fallback where OPFS is unavailable). A `navigator.locks` single-tab lock prevents two tabs from corrupting the same disk, while a `BroadcastChannel` handoff lets an idle landing-page tab automatically yield its background VM and disk lock when another tab opens an active lab (a second active lab tab falls back to memory-only `snapshot` mode with a warning banner). Confirmation-gated **Reset Lab Files** (all five activities) and **Factory Reset VM** controls provide safe recovery — and **Factory Reset VM** / **Restart VM** remain enabled even if a boot fails.
- **Browser fingerprint inspector:** Displays the first 32 hexadecimal characters of a SHA-256 fingerprint computed from browser and environment characteristics.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Student Browser Tab (Cross-Origin Isolated)"]
    UI["Lab Guide & Controls<br/>(index.html, src/main.js)"]
    Term["ghostty-web Terminal<br/>(ghostty-vt.wasm + Canvas)"]
    Worker["Web Worker<br/>unkernel.wasm (Linux 7.x + kwemu)"]
    IDB["OPFS (or IndexedDB fallback)<br/>Persistent ext4 Overlay (kwdata)"]

    UI -- "cmd chips / vm.exec() grader" --> Worker
    Term <-- "PTY I/O & resize" --> Worker
    Worker <-- "read/write upper layer (navigator.locks)" --> IDB
  end

  subgraph Hosting["Static Hosting (Local Vite / Nginx / Cloudflare Workers + R2)"]
    Assets["App Bundle + unkernel.wasm + ghostty-vt.wasm"]
    EROFS["debian-trixie.erofs<br/>(Read-only lower layer, LABEL=kwroot)"]
  end

  Assets -- "HTTPS (COOP/COEP)" --> Browser
  EROFS -- "Lazy HTTP 206 Range Requests" --> Worker
```

### Runtime Layers

1. **Kernel & CPU (`unkernel.wasm`):** Linux 7.x compiled natively to WebAssembly with a real MMU, overlayfs, ext4, and EROFS. Unmodified `aarch64` Linux binaries run on `kwemu` (an embedded CPU emulator with a runtime Wasm JIT) inside a Web Worker.
2. **Root Filesystem (`public/distros/debian-<version>.erofs`):** Read-only, Zstd-compressed, 3-tier ordered EROFS image mounted as the lower layer of `overlayfs` (`LABEL=kwroot`). Stamped with a `KWDISTRO` v1 header (4 MiB eager prefetch, 40 MiB background warm-set) and fetched lazily via HTTP `Range` requests (content-addressed in production builds).
3. **Persistence (`kwdata` in OPFS, with IndexedDB fallback):** All writes inside the guest go to an OPFS-backed `ext4` upper layer (`kwdisk/kwdata-v1`), with automatic one-way migration from legacy IndexedDB disks and graceful IndexedDB fallback where OPFS is unavailable. Only one tab holds the persistent write lock at a time via `navigator.locks` (with `BroadcastChannel` lock handoff from idle landing-page tabs); additional active lab tabs open in temporary `snapshot` mode.
4. **Guest Init (`scripts/kw-init`):** Mounts `/dev/pts` and `/dev/shm`, starts `/usr/bin/kwbox tty serve` (enabling `vm.exec()` and `vm.spawn()` over vsock), and launches an interactive `bash` login shell as `student` (uid `1000`).

---

## Key Design Decisions

### 1. Client-Side Wasm Linux vs. Server Containers / Pyodide
- **Why not Pyodide?** Students need real `bash`, `grep`, `tree`, `cron`, `nano`/`vim`, exit codes, and Linux filesystem semantics alongside Python — not a browser-only Python runtime.
- **Why not Docker/Kubernetes per student?** Running `unkernel` client-side eliminates server compute costs, cold container spin-up, and sandbox-escape risk while scaling statically to any class size.

### 2. 3-Tier Ordered, Zstd-Compressed EROFS with `KWDISTRO` Prefetch
- `scripts/make-ordered-tar.py` orders rootfs files deterministically into **boot** (init, `bash`, coreutils, lab starter files), **warm** (Python, `vim`, `nano`, `cron`, common utilities), and **cold** tiers before packing with `mkfs.erofs --tar=f --sort=none -zzstd,level=15 -C131072 -Efragments,dedupe -L kwroot` (~64.5 MB).
- `scripts/stamp-distro-header.py` stamps `unkernel`'s 136-byte `KWDISTRO` v1 header into the leading 1024 zeroed bytes so the browser eagerly prefetches the first 4 MiB (boot tier) and warms the first 40 MiB in the background over HTTP `Range` requests.
- `scripts/vimrc` disables unused built-in Vim plugins (`netrw`, `tar`, `zip`, `matchparen`, etc.) to minimize cold-start Range reads when opening `vim`.
- In `scripts/Dockerfile.image`, the built EROFS image is content-addressed by SHA-256 (`debian-<version>-<sha256>.erofs`) with a fixed timestamp (`2020-01-01 00:00`) so Nginx serves identical `ETag` validators across container builds and replicas.

### 3. Cross-Bootstrapping `arm64` on `amd64` Docker Hosts Without QEMU/`binfmt_misc`
- Building `scripts/Dockerfile.image` works on standard `linux/amd64` Docker hosts without `--privileged` or host `binfmt_misc`:
  1. `fakeroot mmdebstrap --mode=chrootless --architectures=arm64 --variant=minbase --include=bash,grep` creates the base Debian trixie `arm64` rootfs natively.
  2. `apt-get --download-only` + `dpkg-deb -x` unpacks `nano`, `vim`, `tree`, `cron`, and supporting `arm64` packages and their dependencies.
  3. **Python 3.15.3** (`astral-sh/python-build-standalone`, `aarch64-unknown-linux-gnu-install_only_stripped`) is extracted into `/usr/local`.

### 4. Baked Lab Files, Read-Only Reset Templates & Resilient `python` Symlinks
- Starter files for all five activities (`scripts/act1/`, `scripts/act2/`, `scripts/act3/`, `scripts/act7/`, and `scripts/act8/`) are baked directly into `/home/student/{act1,act2,act3,act7,act8}` inside the EROFS image, keeping browser startup fast (~350–700 ms).
- Pristine read-only templates are stored under `/usr/share/cprg217/` (`root:root`) so **Reset Lab Files** can cleanly restore `~/act1`, `~/act2`, `~/act3`, `~/act7` (including clearing `reports/`, `logs/`, and `crontab`), and `~/act8` without touching other labs or shell configs.
- `/usr/local/bin/python`, `/usr/bin/python`, and `/usr/bin/python3` all symlink to `/usr/local/bin/python3` (Python 3.15.3) so both `python` and `python3` work reliably — even if a returning student has an older saved disk overlay.

### 5. Background VM Pre-boot, SPA Routing & Activity Switching
- `index.html`, `src/catalog.js`, and `src/main.js` keep persistent `#catalog-view` and `#workspace-view` containers and route between `/` and `?lab=actX` with `history.pushState`/`popstate` (plain left-clicks stay in-page; Cmd/Ctrl/middle-clicks still open new tabs).
- On `/`, `prebootInBackground()` starts `createKernel()` and `initGhostty()` in the background and mirrors status to the catalog header. When an activity opens, `enterLab()` reuses the running VM, lazily starts `/usr/sbin/cron` as `root` for Activity 7, ensures `/home/student/<folder>` exists, and spawns a fresh student Bash PTY with `cwd: /home/student/<folder>` (avoiding sending `cd` into an open editor). Returning to the same activity from `/` preserves the existing PTY and scrollback.
- On actual tab close or external navigation, a `pagehide` listener stops the VM worker and releases the disk lock cleanly, while `deploy/nginx.conf` serves `index.html` with `Cache-Control: no-store` to prevent browser bfcache races against active WASM/Worker/OPFS handles.

### 6. `ghostty-web` Terminal & Vite Configuration
- Uses `ghostty-web` (`0.4.0-next.25.g835eb27`, built from `main` commit `835eb2749f` via npm's `next` dist-tag) for Ghostty's WASM VT100/xterm parser with an xterm.js-compatible API (`Terminal`, `FitAddon`, `options.fontSize`).
- On **Restart VM**, `src/main.js` explicitly leaves the alternate screen buffer and clears scrollback before disposing the terminal instance so freed `ghostty-vt.wasm` heap cells never bleed prior `vim` text into a new session.
- Both `unkernel` and `ghostty-web` are listed in `vite.config.js` → `optimizeDeps.exclude` so Vite preserves `import.meta.url` resolution for `unkernel.wasm` and `ghostty-vt.wasm`.
- Vite dev/preview servers send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` so `SharedArrayBuffer` and Web Worker mode are enabled.

### 7. Single-Tab Disk Lock, Multi-Tab Handoff & Two-Tier Reset Controls
- `src/main.js` requests an exclusive Web Lock (`navigator.locks`, `"cprg217-unkernel-data-disk"`) with `{ ifAvailable: true }` before mounting the OPFS/IndexedDB data disk. To prevent an idle landing-page tab from blocking a newly opened lab tab, tabs coordinate over `BroadcastChannel("cprg217-disk-lock")`: if a tab opens an active lab while another tab is idle on `/`, the idle tab stops its background VM and releases the lock so the active lab tab acquires persistent storage. An idle catalog tab also skips background boot if another tab already holds the lock. When two active lab tabs are open concurrently, the second tab boots in `mode: "snapshot"` (memory-only), shows a warning banner, and disables **Factory Reset VM** until the other tab is closed.
- **Reset Lab Files** restores only the active lab's starter files (preserving `~/.bashrc`, history, and other labs), whereas **Factory Reset VM** wipes the saved OPFS and IndexedDB disks (`resetDataDisk()`) and reboots. Both require confirmation via `#confirm-dialog`, and **Factory Reset VM** / **Restart VM** stay enabled on boot failures so students can recover if a saved disk becomes out of sync with an updated EROFS image.
- Networking is disabled by default: all required tools are baked into the image, avoiding the need to operate a Wisp WebSocket-to-TCP proxy.

---

## Project Structure

```text
cprg-217-web-labs/
├── index.html                        # Persistent catalog and workspace SPA shell
├── vite.config.js                    # Vite 8 config with COOP/COEP headers & WASM optimizeDeps excludes
├── package.json                      # Dependencies (unkernel, ghostty-web, @noble/hashes, vite) & scripts
├── package-lock.json                 # Locked npm dependency tree
├── compose.yaml                      # Local Docker Compose setup (builds & serves via nginx on :8080)
├── build-oci-image.sh                # Multi-platform (amd64/arm64) Docker Hub build & tag publisher
├── .dockerignore                     # Excludes local build artifacts and node_modules from Docker context
├── deploy/
│   ├── 40-server-name.sh             # Nginx entrypoint hook writing optional SERVER_NAME label
│   ├── nginx.conf                    # Production nginx config (COOP/COEP, no-store on index.html, immutable assets & EROFS)
│   └── kubernetes.yaml               # Kubernetes Deployment & Service manifest
├── src/
│   ├── catalog.js                    # Activity metadata, SPA pushState/popstate routing, and catalog UI
│   ├── workspace.html                # Shared split-pane workspace shell, toolbar, and modals
│   ├── act1.html                     # Activity 1: Python File Processing lab guide
│   ├── act2.html                     # Activity 2: Project Workspace Builder lab guide
│   ├── act3.html                     # Activity 3: Linux System Information Collector lab guide
│   ├── act7.html                     # Activity 7: Scheduled System Reporting lab guide
│   ├── act8.html                     # Activity 8: Broken Automation Rescue lab guide
│   ├── main.js                       # Background VM lifecycle, PTY cwd switching, BroadcastChannel lock handoff & UI
│   ├── check-stream.js               # Streaming JSONL grader runner over vm.spawn()
│   ├── opfs-migrate-worker.js        # Background Web Worker for one-way IndexedDB -> OPFS disk migration
│   ├── lab-act1.js                   # Activity 1 starter reset helper and 5-check grader
│   ├── lab-act2.js                   # Activity 2 5-check grader
│   ├── lab-act3.js                   # Activity 3 5-check grader
│   ├── lab-act7.js                   # Activity 7 reset helper and single-process 5-check cron grader
│   ├── lab-act8.js                   # Activity 8 reset helper and test_rescue.py grader
│   └── style.css                     # Dark/light themes, split-pane layout, banners, chips & check cards
├── scripts/
│   ├── Dockerfile.image              # Multi-stage Debian trixie (arm64) EROFS builder + nginx web stage
│   ├── image-version                 # Current EROFS image version stamp (e.g. trixie-lab-16)
│   ├── build-image.sh                # Builds & extracts public/distros/debian-<version>.erofs
│   ├── make-ordered-tar.py           # 3-tier (boot/warm/cold) deterministic tar ordering for EROFS
│   ├── stamp-distro-header.py        # Stamps KWDISTRO v1 prefetch/background header into EROFS image
│   ├── kw-init                       # Guest PID 1 init script (devpts/shm, kwbox tty serve, bash login)
│   ├── bashrc                        # Student shell prompt, EDITOR=nano, and aliases (ll, la, l, vi, vim)
│   ├── vimrc                         # Default Vim configuration (disables unused plugins for fast Range reads)
│   ├── test-image.mjs                # Headless unkernel/node smoke test for the local EROFS image
│   ├── test-oci-image.mjs            # End-to-end HTTP Range, ETag, and guest Python smoke test for OCI builds
│   ├── next-docker-tag.py            # Computes next YYYYMMDD.N tag from Docker Hub for build-oci-image.sh
│   ├── act1/                         # Activity 1 starter files (file_detective.py + evidence/)
│   ├── act2/                         # Activity 2 starter scaffold (create-workspace.sh)
│   ├── act3/                         # Activity 3 starter scaffold (linux-sys-info.sh)
│   ├── act7/                         # Activity 7 starter files (daily-report.sh + data/servers.txt)
│   └── act8/                         # Activity 8 starter files and sandbox
└── public/
    └── distros/
        └── debian-trixie.erofs       # Generated EROFS image (gitignored; build via npm run build:image)
```

---

## Getting Started

### Prerequisites
- **Node.js** `>= 24`
- **Docker** (for building `public/distros/debian-trixie.erofs`)
- A browser with **WebAssembly JSPI** support:
  - Chrome / Edge `137+`
  - Firefox `153+`
  - Safari `27+`

### Commands

```bash
# 1. Install dependencies
npm install

# 2. Build the Debian trixie (arm64) EROFS image
npm run build:image

# 3. Run the headless unkernel/node smoke test
npm run test:image

# 4. Start the local dev server (http://127.0.0.1:5173/)
npm run dev
# or start the dev server and listen on all host IPs
npm run dev -- --host
```

---

## Deploying to Cloudflare

This project is designed to deploy statically to Cloudflare with zero per-student compute cost:

1. **Frontend + WASM (`dist/`):** Deploy to **Cloudflare Workers (Static Assets)** or **Cloudflare Pages**. `unkernel.wasm` (~12.8 MB) and `ghostty-vt.wasm` (~423 KB) both fit under the 25 MiB per-file static asset limit.
2. **Rootfs Image (`debian-trixie.erofs`):** Upload to **Cloudflare R2** (zero egress fees, native HTTP `Range` request support, no 25 MiB cap) and point `DISTRO_URL` in `src/main.js` at the R2 URL.
3. **Required Headers:**
   - On the web app (`_headers` or Worker middleware):
     ```text
     /*
       Cross-Origin-Opener-Policy: same-origin
       Cross-Origin-Embedder-Policy: require-corp
     ```
   - On the R2 bucket / Worker serving `debian-trixie.erofs`: allow `Range` requests via CORS and return `Cross-Origin-Resource-Policy: cross-origin`.

## Docker Compose and Kubernetes

The production container serves the static app and its Debian EROFS image together. The multi-stage build creates the root filesystem, builds the Vite app, and copies both into an nginx runtime. nginx serves byte-range requests and the cross-origin isolation headers needed by the browser VM. The image build downloads Debian packages and the Python standalone release, and can take some time. The EROFS builder currently requires an amd64 build platform (an arm64 host needs amd64 emulation).

Set `SERVER_NAME` to a public-facing label for the host (for example, `SERVER_NAME=app-srv-p700` in a Compose `.env` file). The container exposes that value on the landing page; it is supplied explicitly, not detected from the Docker host. Leave it unset to hide the label. Recreate the container after changing it. Do not put secrets in this value.

Run locally with Docker Compose:

```bash
docker compose up --build -d
# Open http://localhost:8080
docker compose logs -f web
docker compose down
```

To build and publish an OCI-compatible container image for a cluster, replace the registry and tag with your own:

```bash
docker build -f scripts/Dockerfile.image --target web -t registry.example.com/unkernel-lab:1.0.0 .
docker push registry.example.com/unkernel-lab:1.0.0
```

Update the image in `deploy/kubernetes.yaml` to the published reference, then deploy and access it:

```bash
kubectl apply -f deploy/kubernetes.yaml
kubectl rollout status deployment/unkernel-lab
kubectl port-forward service/unkernel-lab 8080:80
```

Open `http://localhost:8080`. For access beyond the local machine, configure an Ingress or other cluster networking with HTTPS. Any proxy or CDN in front of the service must preserve the isolation headers and HTTP range requests. The service is stateless; student sessions run in their browsers.

### Publish a multi-platform image

On a Linux build host with Docker Buildx, Node.js 26+, Python 3.8+, `flock`, and `timeout`, run `docker login`, `npm ci`, and `./build-oci-image.sh`. The script pushes a dated tag such as `20261201.1` for `linux/amd64` and `linux/arm64`. It verifies both platforms are present, starts the candidate on the local Docker engine, checks the packaged image's HTTP byte ranges and ETags, and starts Python in the guest. After those checks pass, it promotes the same digest to `latest` and prints the digest for deployment or rollback.

The date uses the build host's local timezone. The script checks Docker Hub's paginated tag listing and increments the highest number for that date. For a private repository, set `DOCKER_HUB_TOKEN` to a Docker Hub API bearer token with repository access. Docker login is still required for the push. The publisher locks tag selection through promotion for the same user on the same host. If publishing from multiple hosts or CI runners, serialize the jobs in CI so they share one release queue.

The script reuses the `cprg-217-multiplatform` builder and its cached layers between runs. Set `BUILDX_BUILDER` to select another builder. The root filesystem packer runs on `linux/amd64`, so an arm64-only builder needs amd64 emulation or an amd64 build node. To reuse the intermediate layers, including the EROFS packer, on fresh builders, set `BUILDX_CACHE_REF` to a dedicated registry cache reference such as `hongsait/cprg-217-web-labs:buildcache`. The publishing credentials need write access to that cache reference.
