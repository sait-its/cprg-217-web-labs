# unkernel-lab

A browser-based Linux lab environment for learning **Python** and **Bash** for **CPRG217 Scripting**. The landing page opens five activities: Python File Processing (1), Project Workspace Builder (2), Linux System Information Collector (3), Scheduled System Reporting (7), and Broken Automation Rescue (8). Each activity has a direct link (for example, <code>?lab=act7</code>) and its own folder in the shared student home directory.

It boots a real **Linux 7.x kernel** and **Debian 13 (trixie) `aarch64`** userland entirely inside the student's browser tab using WebAssembly ([`pithings/unkernel`](https://github.com/pithings/unkernel)) and renders the interactive terminal with [`coder/ghostty-web`](https://github.com/coder/ghostty-web). No backend containers, VMs, or per-student server compute are required.

---

## Features

- **Real Linux in the browser (~350–700 ms boot):** Debian 13 (trixie) `arm64` with `bash 5.2`, `grep 3.11`, `tree 2.2`, `Python 3.15.2`, `nano 8.4`, and Vim.
- **Ghostty WASM terminal (`ghostty-web`):** Crisp `<canvas>` rendering, full ANSI color & Unicode box-drawing support, adjustable font size (`A⌄` / `A⌃`, persisted in `localStorage`), and dynamic PTY resize (`SIGWINCH`).
- **Split-pane interactive lab guide:** Tabbed instructions (`Overview`, `Part 1`, `Part 2`, `Part 3`, `Check & Submit`), clickable command chips that execute directly in the live shell, and a draggable divider clamped between `1/3` and `1/2` of the viewport width.
- **In-browser auto-grader (`vm.exec`):** Evaluates all 5 Activity 1 submission requirements directly inside the running VM (hash output, nonexistent folder error handling, file-instead-of-folder error handling, `--dedupe` duplicate detection, and read-only `evidence/` integrity).
- **Persistent workspace + safe resets:** Student edits persist across reloads in an IndexedDB-backed `ext4` overlay disk, with confirmation-gated **Reset Lab Files** and **Factory Reset VM** controls.
- **Browser fingerprint inspector:** Displays the first 32 hexadecimal characters of a SHA-256 fingerprint computed from browser and environment characteristics.

---

## Architecture

```mermaid
flowchart LR
  subgraph Browser["Student Browser Tab (Cross-Origin Isolated)"]
    UI["Lab Guide & Controls<br/>(index.html, src/main.js)"]
    Term["ghostty-web Terminal<br/>(ghostty-vt.wasm + Canvas)"]
    Worker["Web Worker<br/>unkernel.wasm (Linux 7.x + kwemu)"]
    IDB["IndexedDB<br/>Persistent ext4 Overlay (kwdata)"]

    UI -- "cmd chips / vm.exec() grader" --> Worker
    Term <-- "PTY I/O & resize" --> Worker
    Worker <-- "read/write upper layer" --> IDB
  end

  subgraph Hosting["Static Hosting (Local Vite / Cloudflare Workers + R2)"]
    Assets["App Bundle + unkernel.wasm + ghostty-vt.wasm"]
    EROFS["debian-trixie.erofs<br/>(Read-only lower layer, LABEL=kwroot)"]
  end

  Assets -- "HTTPS (COOP/COEP)" --> Browser
  EROFS -- "Lazy HTTP 206 Range Requests" --> Worker
```

### Runtime Layers

1. **Kernel & CPU (`unkernel.wasm`):** Linux 7.x compiled natively to WebAssembly with a real MMU, overlayfs, ext4, and EROFS. Unmodified `aarch64` Linux binaries run on `kwemu` (an embedded CPU emulator with a runtime Wasm JIT) inside a Web Worker.
2. **Root Filesystem (`public/distros/debian-trixie.erofs`):** Read-only EROFS image mounted as the lower layer of `overlayfs` (`LABEL=kwroot`). The browser fetches only the 256 KiB blocks actually read via HTTP `Range` requests.
3. **Persistence (`kwdata` in IndexedDB):** All writes inside the guest go to an IndexedDB-backed `ext4` upper layer, keeping student work across page reloads.
4. **Guest Init (`scripts/kw-init`):** Mounts `/dev/pts` and `/dev/shm`, starts `/usr/bin/kwbox tty serve` (enabling `vm.exec()` and `vm.spawn()` over vsock), and launches an interactive `bash` login shell as `student` (uid `1000`).

---

## Key Design Decisions

### 1. Client-Side Wasm Linux vs. Server Containers / Pyodide
- **Why not Pyodide?** Students need real `bash`, `grep`, `tree`, `nano`/`vim`, exit codes, and Linux filesystem semantics alongside Python — not a browser-only Python runtime.
- **Why not Docker/Kubernetes per student?** Running `unkernel` client-side eliminates server compute costs, cold container spin-up, and sandbox-escape risk while scaling statically to any class size.

### 2. Uncompressed EROFS (`mkfs.erofs -L kwroot`)
- Compressed EROFS (`-zlz4hc`) can decompress a single pcluster across multiple non-contiguous pages, triggering `vm_map_ram` failures in `unkernel`'s flat `vmalloc`.
- Packing an **uncompressed EROFS** image avoids decompression overhead and `vmap` issues entirely. Even though the image is ~242 MB on disk, `unkernel`'s `HttpBase` streams it lazily via HTTP Range requests, so a browser session only downloads the subset of blocks actually touched.

### 3. Cross-Bootstrapping `arm64` on `amd64` Docker Hosts Without QEMU/`binfmt_misc`
- Building `scripts/Dockerfile.image` works on standard `linux/amd64` Docker hosts without `--privileged` or host `binfmt_misc`:
  1. `fakeroot mmdebstrap --mode=chrootless --architectures=arm64 --variant=minbase --include=bash,grep` creates the base Debian trixie `arm64` rootfs natively.
  2. `apt-get --download-only` + `dpkg-deb -x` unpacks `nano` and `tree` (`arm64`) and their dependencies.
  3. **Python 3.15.2** (`astral-sh/python-build-standalone`, `aarch64-unknown-linux-gnu-install_only_stripped`) is extracted into `/usr/local`; Vim is installed from Debian packages alongside nano and tree.

### 4. Baked Lab Files & Resilient `python` Symlinks
- Official `act1_files.zip` starter files (`scripts/act1/`) are baked directly into `/home/student/act1` inside the EROFS image rather than written at boot, keeping browser startup fast (~350–700 ms).
- `/usr/local/bin/python`, `/usr/bin/python`, and `/usr/bin/python3` all symlink to `/usr/local/bin/python3` (Python 3.15.2) so both `python` and `python3` work reliably — even if a returning student has an older IndexedDB overlay.

### 5. Boot Readiness Synchronization
- `createKernel()` resolves as soon as the kernel starts running, before `/init` finishes mounting `wda`/`wdb` and launching `kw-init`.
- `src/main.js` starts a student Bash session with `vm.spawn()` after the guest command service is ready. The web terminal connects to that session’s pseudo-terminal, which provides a controlling terminal and job control; it then opens the selected activity folder and lists its files.

### 6. `ghostty-web` Terminal & Vite Configuration
- Uses `ghostty-web` (`0.4.0`) for Ghostty's WASM VT100/xterm parser with an xterm.js-compatible API (`Terminal`, `FitAddon`, `options.fontSize`).
- Both `unkernel` and `ghostty-web` are listed in `vite.config.js` → `optimizeDeps.exclude` so Vite preserves `import.meta.url` resolution for `unkernel.wasm` and `ghostty-vt.wasm`.
- Vite dev/preview servers send `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` so `SharedArrayBuffer` and Web Worker mode are enabled.

### 7. Two-Tier Reset Controls & Offline-by-Default
- **Reset Lab Files** restores only `~/act1` (preserving `~/.bashrc`, history, and editor configs), whereas **Factory Reset VM** wipes the entire IndexedDB disk (`resetDataDisk()`) and reboots. Both require confirmation via `#confirm-dialog` with explicit data-loss warnings.
- Networking is disabled by default: all required tools are baked into the image, avoiding the need to operate a Wisp WebSocket-to-TCP proxy.

---

## Project Structure

```text
unkernel-lab/
├── index.html                  # Split-pane lab UI, toolbar, confirmation & fingerprint modals
├── vite.config.js              # Vite 8 config with COOP/COEP headers & WASM optimizeDeps excludes
├── package.json                # Dependencies (unkernel, ghostty-web, vite) & npm scripts
├── src/
│   ├── main.js                 # VM boot lifecycle, ghostty-web wiring, resizer, font & modal logic
│   ├── lab-act1.js             # Official act1 starter bytes, reset helper, and 5-check vm.exec() grader
│   └── style.css               # Dark theme, split-pane layout, modal & check-card styles
├── scripts/
│   ├── Dockerfile.image        # Reproducible Debian trixie (arm64) EROFS builder
│   ├── build-image.sh          # Builds & extracts public/distros/debian-trixie.erofs
│   ├── kw-init                 # Guest PID 1 init script (devpts/shm, kwbox tty serve, bash login)
│   ├── bashrc                  # Student shell prompt & aliases (ll, la, l, vi, vim)
│   ├── test-image.mjs          # Headless unkernel/node smoke test for the EROFS image
│   └── act1/                   # Official CPRG217 Activity 1 starter files baked into ~/act1
└── public/
    └── distros/
        └── debian-trixie.erofs # Generated EROFS image (gitignored; build via npm run build:image)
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
```

---

## Deploying to Cloudflare

This project is designed to deploy statically to Cloudflare with zero per-student compute cost:

1. **Frontend + WASM (`dist/`):** Deploy to **Cloudflare Workers (Static Assets)** or **Cloudflare Pages**. `unkernel.wasm` (~13.5 MB) and `ghostty-vt.wasm` (~423 KB) both fit under the 25 MiB per-file static asset limit.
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

Log in with `docker login`, then run `./build-oci-image.sh`. It builds and pushes `hongsait/cprg-217-web-labs` for `linux/amd64` and `linux/arm64` under both `latest` and a dated tag such as `20261201.1`. The date uses the build host's local timezone. The script checks all Docker Hub tag pages and increments the highest number for that date; it stops if the lookup fails. For a private repository, set `DOCKER_HUB_TOKEN` to a Docker Hub API bearer token with repository access. Docker login is still required for the push.

Docker Buildx and Python 3 are required. The script creates a reusable Docker container builder named `cprg-217-multiplatform` if necessary; set `BUILDX_BUILDER` to use another builder. The root filesystem packer runs on `linux/amd64`, so an arm64-only builder needs amd64 emulation or an amd64 build node. Run only one publishing process at a time: Docker Hub tag lookup and publishing are not an atomic reservation, so concurrent builds can select the same date tag.
