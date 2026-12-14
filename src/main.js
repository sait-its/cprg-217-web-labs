import { FitAddon, init as initGhostty, Terminal } from "ghostty-web";
import { sha256 } from "@noble/hashes/sha2.js";
import {
  checkSupport,
  clearMovedDataDisk,
  createKernel,
  dataDiskInfo,
  opfsAvailable,
  resetDataDisk,
} from "unkernel/web";
import { resetActivity8, runActivity8Checks } from "./lab-act8.js";
import { resetActivity7, runActivity7Checks } from "./lab-act7.js";
import { resetActivity3, runActivity3Checks } from "./lab-act3.js";
import { resetActivity2, runActivity2Checks } from "./lab-act2.js";
import { provisionLabFiles, runLabChecks } from "./lab-act1.js";
import workspaceHtml from "./workspace.html?raw";
import imageVersion from "../scripts/image-version?raw";

const guides = import.meta.glob("./act*.html", { query: "?raw", import: "default" });
const guideCache = new Map();

const DISTRO_URL = import.meta.env.VITE_DISTRO_URL ?? `/distros/debian-${imageVersion.trim()}.erofs`;
const DISK_LOCK_NAME = "cprg217-unkernel-data-disk";
const DISK_LOCK_CHANNEL = "cprg217-disk-lock";
const LOCK_YIELD_TIMEOUT_MS = 1500;

const FONT_DEFAULT = 14;
const FONT_MIN = 10;
const FONT_MAX = FONT_DEFAULT + 6;
const FONT_STORAGE_KEY = "unkernel-lab-font-size";

const GUIDE_FONT_DEFAULT = 14;
const GUIDE_FONT_MIN = 10;
const GUIDE_FONT_MAX = GUIDE_FONT_DEFAULT + 6;
const GUIDE_FONT_STORAGE_KEY = "unkernel-lab-guide-font-size";

const THEME_STORAGE_KEY = "unkernel-lab-theme";

const TERM_THEMES = {
  dark: {
    background: "#090c10",
    foreground: "#e6edf3",
    cursor: "#3fb950",
    black: "#484f58",
    red: "#ff7b72",
    green: "#3fb950",
    yellow: "#d29922",
    blue: "#58a6ff",
    magenta: "#bc8cff",
    cyan: "#39c5cf",
    white: "#b1bac4",
    brightBlack: "#6e7681",
    brightRed: "#ffa198",
    brightGreen: "#56d364",
    brightYellow: "#e3b341",
    brightBlue: "#79c0ff",
    brightMagenta: "#d2a8ff",
    brightCyan: "#56d4dd",
    brightWhite: "#f0f6fc",
  },
};

const ghosttyReady = initGhostty();

let workspaceRoot = null;
let onNavigateCatalogCb = null;
let onThemeChangeCb = null;
let onStatusChangeCb = null;

// DOM references populated once in initWorkspace()
let statusDot = null;
let statusText = null;
let banner = null;
let brandTitle = null;
let btnCheck = null;
let btnResetLab = null;
let btnRestart = null;
let btnResetDisk = null;
let btnTheme = null;
let iconSun = null;
let iconMoon = null;
let btnFingerprint = null;
let btnFontDec = null;
let btnFontInc = null;
let btnGuideFontDec = null;
let btnGuideFontInc = null;
let guideContent = null;
let tabList = null;
let terminalQuick = null;
let terminalHost = null;
let fpDialog = null;
let fpHashEl = null;
let fpCopyBtn = null;
let fpCloseBtn = null;
let fpStatus = null;
let confirmDialog = null;
let confirmTitle = null;
let confirmBody = null;
let confirmCancel = null;
let confirmOk = null;

// Runtime state
let activeLab = null;
let lastShellLabId = null;
let routeSeq = 0;
let checkRunId = 0;
let checksRunning = false;
let activeCheckAbort = null;
let unloading = false;

let vm = null;
let shell = null;
let term = null;
let fitAddon = null;
let termInputDisposable = null;
let termResizeDisposable = null;
let bootOutputUnsub = null;

let diskLock = null;
let bootEpoch = 0;
let bootPromise = null;
let vmStatusState = "booting";
let vmStatusText = "";
let readyStatusLabel = "";
let cronStartedForVm = null;
let yieldingLockPromise = null;

let currentFontSize = Math.min(
  FONT_MAX,
  Math.max(FONT_MIN, Number(localStorage.getItem(FONT_STORAGE_KEY)) || FONT_DEFAULT)
);
let currentGuideFontSize = Math.min(
  GUIDE_FONT_MAX,
  Math.max(GUIDE_FONT_MIN, Number(localStorage.getItem(GUIDE_FONT_STORAGE_KEY)) || GUIDE_FONT_DEFAULT)
);

const lockChannel =
  typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(DISK_LOCK_CHANNEL) : null;

function makeRequestId() {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function tryAcquireLockNow() {
  if (typeof navigator === "undefined" || !navigator.locks) {
    return Promise.resolve({ persistent: true, release: () => {} });
  }
  return new Promise((resolve) => {
    navigator.locks.request(DISK_LOCK_NAME, { ifAvailable: true }, (lock) => {
      if (!lock) {
        resolve({ persistent: false, release: () => {} });
        return;
      }
      let releaseFn = null;
      const held = new Promise((done) => {
        releaseFn = done;
      });
      resolve({
        persistent: true,
        release: () => {
          if (releaseFn) {
            const fn = releaseFn;
            releaseFn = null;
            fn();
          }
        },
      });
      return held;
    });
  });
}

function requestIdleTabLockYield() {
  if (!lockChannel) return Promise.resolve(false);
  return new Promise((resolve) => {
    const reqId = makeRequestId();
    let settled = false;
    const finish = (released) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      lockChannel.removeEventListener("message", onMessage);
      resolve(released);
    };
    const onMessage = (event) => {
      const msg = event.data;
      if (!msg || msg.id !== reqId) return;
      if (msg.type === "disk-lock-released") finish(true);
      else if (msg.type === "disk-lock-busy") finish(false);
    };
    const timer = setTimeout(() => finish(false), LOCK_YIELD_TIMEOUT_MS);
    lockChannel.addEventListener("message", onMessage);
    lockChannel.postMessage({ type: "request-disk-lock", id: reqId });
  });
}

async function acquireDiskLock({ requestYield = false } = {}) {
  const first = await tryAcquireLockNow();
  if (first.persistent || !requestYield) return first;

  const released = await requestIdleTabLockYield();
  if (!released) return first;

  return tryAcquireLockNow();
}

function releaseHeldDiskLock() {
  if (diskLock) {
    const oldLock = diskLock;
    diskLock = null;
    oldLock.release();
  }
}

function isSnapshotMode() {
  return Boolean(diskLock && !diskLock.persistent);
}

async function yieldIdleVmAndLock() {
  if (yieldingLockPromise) return yieldingLockPromise;
  yieldingLockPromise = (async () => {
    // Cancel any in-flight checks and background boot
    cancelActiveChecks();
    bootEpoch++;
    const inflight = bootPromise;
    if (inflight) {
      try {
        await inflight;
      } catch {
        // ignore aborted boot errors
      }
    }
    stopBootOutput();
    await closeShell();
    if (vm) {
      const oldVm = vm;
      vm = null;
      cronStartedForVm = null;
      await stopKernel(oldVm, { sync: true });
    }
    releaseHeldDiskLock();
    readyStatusLabel = "";
    setStatus("booting", "");
  })().finally(() => {
    yieldingLockPromise = null;
  });
  return yieldingLockPromise;
}

if (lockChannel) {
  lockChannel.addEventListener("message", async (event) => {
    const msg = event.data;
    if (!msg || msg.type !== "request-disk-lock" || !msg.id) return;

    // Only the tab actually holding (or booting with) the persistent lock responds.
    const holdingPersistent = Boolean(diskLock?.persistent);
    if (!holdingPersistent) return;

    if (activeLab !== null) {
      lockChannel.postMessage({ type: "disk-lock-busy", id: msg.id });
      return;
    }

    // Idle on catalog landing page: gracefully stop the background VM and hand off the disk lock.
    await yieldIdleVmAndLock();
    if (!unloading) {
      lockChannel.postMessage({ type: "disk-lock-released", id: msg.id });
    }
  });
}

function migrateIdbToOpfs(onProgress) {
  return new Promise((resolve, reject) => {
    const worker = new Worker(
      new URL("./opfs-migrate-worker.js", import.meta.url),
      { type: "module" }
    );
    const cleanup = () => worker.terminate();
    worker.addEventListener("message", (event) => {
      const msg = event.data;
      if (msg?.type === "progress") {
        onProgress?.(msg);
      } else if (msg?.type === "done") {
        cleanup();
        resolve(msg.result);
      } else if (msg?.type === "error") {
        cleanup();
        const err = new Error(msg.message || "OPFS migration failed");
        err.name = msg.name || "Error";
        reject(err);
      }
    });
    worker.addEventListener("error", (event) => {
      cleanup();
      reject(event.error || new Error(event.message || "OPFS migration worker failed"));
    });
    worker.postMessage({ start: true });
  });
}

async function resolveDiskBackend() {
  if (!(await opfsAvailable())) return "idb";

  try {
    const [opfsInfo, idbInfo] = await Promise.all([
      dataDiskInfo({ backend: "opfs" }),
      dataDiskInfo({ backend: "idb" }),
    ]);

    if (opfsInfo.complete) {
      if (idbInfo.fenced && (idbInfo.blocks ?? 0) > 0) {
        clearMovedDataDisk().catch((err) => console.warn("clearMovedDataDisk:", err));
      }
      return "opfs";
    }

    if (idbInfo.exists && idbInfo.complete && !idbInfo.fenced) {
      setStatus("booting", "Migrating saved disk to OPFS…");
      await migrateIdbToOpfs(({ done, total }) => {
        if (total > 0) {
          const pct = Math.min(100, Math.round((done / total) * 100));
          setStatus("booting", `Migrating saved disk to OPFS (${pct}%)…`);
        }
      });
      clearMovedDataDisk().catch((err) => console.warn("clearMovedDataDisk:", err));
    }

    return "opfs";
  } catch (err) {
    console.warn("OPFS unavailable or migration failed, falling back to IndexedDB:", err);
    return "idb";
  }
}

function askConfirm({ title, body, confirmLabel }) {
  return new Promise((resolve) => {
    confirmTitle.textContent = title;
    confirmBody.textContent = body;
    confirmOk.textContent = confirmLabel;

    const cleanup = (result) => {
      confirmCancel.removeEventListener("click", onCancel);
      confirmOk.removeEventListener("click", onOk);
      confirmDialog.removeEventListener("cancel", onCancel);
      if (confirmDialog.open) confirmDialog.close();
      resolve(result);
    };

    const onCancel = () => cleanup(false);
    const onOk = () => cleanup(true);

    confirmCancel.addEventListener("click", onCancel);
    confirmOk.addEventListener("click", onOk);
    confirmDialog.addEventListener("cancel", onCancel);
    confirmDialog.showModal();
  });
}

function setStatus(state, text) {
  vmStatusState = state;
  vmStatusText = text;
  if (statusDot) statusDot.className = `brand-dot ${state}`;
  if (statusText) statusText.textContent = text;
  if (onStatusChangeCb) {
    const catalogLabel =
      !text
        ? ""
        : state === "ready"
        ? "VM ready"
        : state === "error"
        ? text
        : "Warming up VM…";
    onStatusChangeCb(state, catalogLabel);
  }
}

function showBanner(msg) {
  if (!banner) return;
  banner.textContent = msg;
  banner.classList.remove("hidden");
}

function hideBanner() {
  if (!banner) return;
  banner.classList.add("hidden");
}

function setControlsEnabled(enabled) {
  const active = Boolean(enabled && !checksRunning);
  const downloadScript = guideContent?.querySelector("#download-script");
  const btnCheckPanel = guideContent?.querySelector("#btn-check-panel");
  if (downloadScript) downloadScript.disabled = !active;
  if (btnCheck) btnCheck.disabled = !active;
  if (btnCheckPanel) btnCheckPanel.disabled = !active;
  if (btnResetLab) btnResetLab.disabled = !active;
  const snapshot = isSnapshotMode();
  if (btnResetDisk) {
    btnResetDisk.disabled = !active || snapshot;
    btnResetDisk.title = snapshot
      ? "Another tab owns the persistent disk. Close the other tab and click Restart VM first."
      : "";
  }
  if (btnRestart) btnRestart.disabled = !active;
}

export function applyTheme(theme) {
  const name = theme === "light" ? "light" : "dark";
  const isLight = name === "light";
  document.documentElement.dataset.theme = name;
  iconSun?.classList.toggle("hidden", isLight);
  iconMoon?.classList.toggle("hidden", !isLight);
  if (btnTheme) {
    btnTheme.title = isLight ? "Switch to dark mode" : "Switch to light mode";
  }
  localStorage.setItem(THEME_STORAGE_KEY, name);
  terminalHost?.classList.toggle("terminal-light", isLight);
  onThemeChangeCb?.(name);
}

function syncTerminalSize() {
  if (!fitAddon || !term || !terminalHost) return;
  if (terminalHost.clientWidth === 0 || terminalHost.clientHeight === 0) return;
  fitAddon.fit();
  if (shell) {
    shell.resize(term.cols, term.rows);
  }
}

function mountTerminal() {
  if (termInputDisposable) {
    termInputDisposable.dispose();
    termInputDisposable = null;
  }
  if (termResizeDisposable) {
    termResizeDisposable.dispose();
    termResizeDisposable = null;
  }
  if (term) {
    try {
      // Wipe ghostty-vt.wasm cell memory before freeing (createTerminal can reuse freed heap blocks)
      term.write("\x1b[?1049l\x1b[2J\x1b[3J\x1b[H");
      term.dispose();
    } catch {
      // ignore dispose errors
    }
    term = null;
  }
  terminalHost.innerHTML = "";

  const palette = TERM_THEMES.dark;
  term = new Terminal({
    cursorBlink: true,
    fontSize: currentFontSize,
    fontFamily: "ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace",
    theme: palette,
  });
  fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.open(terminalHost);
  if (terminalHost.clientWidth > 0 && terminalHost.clientHeight > 0) {
    fitAddon.fit();
  }
  term.write("\x1b[2J\x1b[3J\x1b[H");
  if (typeof fitAddon.observeResize === "function") {
    fitAddon.observeResize();
  }

  if (typeof term.onResize === "function") {
    termResizeDisposable = term.onResize(({ cols, rows }) => {
      if (shell) shell.resize(cols, rows);
    });
  }
  termInputDisposable = term.onData((data) => {
    writeShell(data);
  });

  if (shell && terminalHost.clientWidth > 0 && terminalHost.clientHeight > 0) {
    shell.resize(term.cols, term.rows);
  }
}

async function ensureTerminalMounted() {
  await ghosttyReady;
  if (!term) {
    mountTerminal();
  }
}

function writeShell(data) {
  if (shell) {
    shell.write(data).catch((error) => console.error("Terminal input failed:", error));
  }
}

async function closeShell() {
  if (!shell) return;
  const oldShell = shell;
  shell = null;
  lastShellLabId = null;
  try {
    await oldShell.close();
  } catch {
    // ignore close errors
  }
}

function stopBootOutput() {
  if (!bootOutputUnsub) return;
  const unsub = bootOutputUnsub;
  bootOutputUnsub = null;
  try {
    unsub();
  } catch {
    // ignore unsubscribe errors
  }
  if (term) term.write("\x1b[0m\r\n");
}

function attachBootOutput(kernel) {
  stopBootOutput();
  const decoder = new TextDecoder();
  bootOutputUnsub = kernel.onOutput((bytes) => {
    if (vm !== kernel || !term) return;
    const text = decoder.decode(bytes, { stream: true });
    if (!text) return;
    const normalized = text.replace(/\r?\n/g, "\r\n");
    term.write(`\x1b[90m${normalized}\x1b[0m`);
  });
}

async function syncKernel(kernel, timeoutMs = 2000) {
  if (!kernel || isSnapshotMode()) return;
  try {
    await Promise.race([
      kernel.sync(),
      new Promise((resolve) => setTimeout(resolve, timeoutMs)),
    ]);
  } catch {
    // ignore sync errors during shutdown/backgrounding
  }
}

async function stopKernel(kernel, { sync = true } = {}) {
  if (!kernel) return;
  if (sync) await syncKernel(kernel);
  try {
    await kernel.stop();
  } catch {
    // ignore stop errors
  }
}

async function startShellForLab(kernel, lab) {
  const folder = lab.folder ?? lab.id;
  const targetDir = `/home/student/${folder}`;

  await ensureTerminalMounted();
  if (vm !== kernel || activeLab?.id !== lab.id) return;

  await closeShell();
  if (vm !== kernel || activeLab?.id !== lab.id) return;

  term.write("\x1b[?1049l\x1b[2J\x1b[3J\x1b[H");
  syncTerminalSize();

  await kernel.exec("mkdir", ["-p", targetDir], { user: "student" }).catch(() => {});
  if (vm !== kernel || activeLab?.id !== lab.id) return;

  const pty = await kernel.spawn("/bin/bash", ["--login", "-i"], {
    user: "student",
    cwd: targetDir,
    cols: term.cols || 80,
    rows: term.rows || 24,
  });
  if (vm !== kernel || activeLab?.id !== lab.id) {
    await pty.close().catch(() => {});
    return;
  }

  stopBootOutput();
  shell = pty;
  lastShellLabId = lab.id;

  const outputDone = pty.output.pipeTo(
    new WritableStream({
      write(bytes) {
        if (vm !== kernel || shell !== pty) return;
        if (term) term.write(bytes);
      },
    })
  );
  outputDone.catch((error) => console.error("Terminal output failed:", error));

  pty.ended
    .then(async () => {
      if (vm !== kernel || shell !== pty) return;
      shell = null;
      lastShellLabId = null;
      if (term) term.writeln("\r\n[session ended — restarting shell]");
      if (activeLab) {
        try {
          await startShellForLab(kernel, activeLab);
        } catch (error) {
          if (vm === kernel) {
            setStatus("error", "Terminal stopped");
            showBanner(`Failed to restart terminal: ${error?.message ?? error}`);
          }
        }
      }
    })
    .catch((error) => {
      if (vm === kernel && shell === pty) {
        shell = null;
        lastShellLabId = null;
        setStatus("error", "Terminal stopped");
        showBanner(`Terminal connection failed: ${error?.message ?? error}`);
      }
    });

  await pty.write("ls -la\n");
}

async function ensureCronRunning(kernel) {
  if (!kernel || cronStartedForVm === kernel) return;
  const daemon = await kernel.exec(
    "sh",
    ["-c", "pgrep -x cron >/dev/null 2>&1 || /usr/sbin/cron"],
    { user: "root" }
  );
  if (daemon.exitCode !== 0) {
    throw new Error(daemon.stderr || "Could not start cron");
  }
  cronStartedForVm = kernel;
}

async function bootVm({ background = false, forceRestart = false } = {}) {
  if (unloading) return null;

  if (!forceRestart) {
    if (vm && !bootPromise) return vm;
    if (bootPromise) {
      const existing = await bootPromise;
      if (existing || background) return existing;
    }
  }

  const myEpoch = ++bootEpoch;
  const run = (async () => {
    hideBanner();
    setControlsEnabled(false);

    if (forceRestart) {
      stopBootOutput();
      await closeShell();
      if (vm) {
        const oldVm = vm;
        vm = null;
        cronStartedForVm = null;
        await stopKernel(oldVm, { sync: true });
      }
    }

    const t0 = performance.now();
    const useWorker = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
    setStatus("booting", "Checking browser support…");

    const termReady = background
      ? ghosttyReady
      : ghosttyReady.then(() => {
          if (!term) mountTerminal();
          term.write("\x1b[90m[lab] Loading unkernel.wasm + Debian trixie image…\x1b[0m\r\n");
        });

    const needLock = useWorker && !diskLock?.persistent;
    const [support, acquiredLock] = await Promise.all([
      checkSupport(),
      needLock ? acquireDiskLock({ requestYield: !background }) : Promise.resolve(diskLock),
    ]);

    if (myEpoch !== bootEpoch || unloading) {
      if (needLock && acquiredLock?.persistent) acquiredLock.release();
      return null;
    }

    // Multi-tab mitigation: if sitting idle on the catalog page and another tab
    // already holds the persistent disk lock, skip booting a throwaway Snapshot VM.
    if (background && activeLab === null && useWorker && !acquiredLock?.persistent) {
      setStatus("booting", "");
      return null;
    }

    diskLock = acquiredLock;

    if (!support.ok) {
      await termReady.catch(() => {});
      setStatus("error", "Unsupported browser");
      showBanner(
        "Your browser is missing required WebAssembly features (such as JSPI):\n" +
          support.problems.join("\n")
      );
      return null;
    }

    setStatus("booting", `Booting Debian trixie (${useWorker ? "worker" : "main"})…`);

    try {
      const diskMode = !useWorker || diskLock?.persistent ? "persistent" : "snapshot";
      const diskBackend =
        useWorker && diskMode === "persistent" ? await resolveDiskBackend() : null;

      if (myEpoch !== bootEpoch || unloading) {
        releaseHeldDiskLock();
        return null;
      }

      const disks = diskBackend
        ? [{ kind: "data", template: "bundled", mode: "persistent", backend: diskBackend }]
        : undefined;

      const [kernel] = await Promise.all([
        createKernel({
          distro: DISTRO_URL,
          worker: useWorker,
          disks,
          onProgress: (p) => {
            if (myEpoch === bootEpoch) {
              setStatus("booting", `Stage: ${p.stage}…`);
            }
          },
        }),
        termReady,
      ]);

      if (myEpoch !== bootEpoch || unloading) {
        await stopKernel(kernel, { sync: false });
        releaseHeldDiskLock();
        return null;
      }

      vm = kernel;
      cronStartedForVm = null;
      attachBootOutput(vm);

      const elapsed = Math.round(performance.now() - t0);
      const modeLabel = useWorker
        ? diskMode === "snapshot"
          ? "Worker · Snapshot"
          : `Worker · ${diskBackend === "opfs" ? "OPFS" : "IDB"}`
        : "Main";
      readyStatusLabel = `Ready (${elapsed} ms · ${modeLabel})`;
      setStatus("ready", readyStatusLabel);

      if (useWorker && diskMode === "snapshot") {
        showBanner(
          "Another browser tab already owns the saved Linux disk. This tab is running in temporary snapshot mode — changes here will not be saved. Close the other tab and click Restart VM to use your persistent disk."
        );
      }

      const runningVm = vm;
      runningVm.exited.then(({ code, kind }) => {
        if (vm !== runningVm) return;
        setStatus("error", `VM exited (${kind}, code ${code})`);
        if (term) term.writeln(`\r\n\x1b[33m[lab] VM exited: ${kind} (code ${code})\x1b[0m`);
      });

      return vm;
    } catch (err) {
      if (myEpoch !== bootEpoch || unloading) return null;
      console.error(err);
      setStatus("error", "Boot failed");
      if (btnRestart) btnRestart.disabled = false;
      if (btnResetDisk) btnResetDisk.disabled = isSnapshotMode();
      const msg = err?.message ?? String(err);
      const hint = msg.includes("Structure needs cleaning")
        ? "\n\nYour browser's saved Linux disk is out of sync with the updated lab image. Click 'Factory Reset VM' in the top bar to reinitialize it."
        : "";
      showBanner(`Failed to boot Debian trixie VM:\n${msg}${hint}`);
      return null;
    }
  })();

  bootPromise = run;
  try {
    return await run;
  } finally {
    if (bootPromise === run) bootPromise = null;
  }
}

async function loadGuideHtml(labId) {
  if (guideCache.has(labId)) return guideCache.get(labId);
  const loader = guides[`./${labId}.html`];
  if (!loader) throw new Error(`Missing guide for ${labId}`);
  const html = await loader();
  guideCache.set(labId, html);
  return html;
}

function renderLabUi(lab, guideHtml) {
  const folder = lab.folder ?? lab.id;
  const dir = `~/${folder}`;
  const title = `CPRG217 · Activity ${lab.id.slice(3)}: ${lab.title}`;

  document.title = title;
  if (brandTitle) brandTitle.textContent = title;
  document.body.dataset.lab = lab.id;
  document.body.dataset.folder = folder;
  if (lab.file) document.body.dataset.file = lab.file;
  else delete document.body.dataset.file;

  if (btnCheck) btnCheck.classList.toggle("hidden", !lab.hasCheck);
  if (btnResetLab) btnResetLab.classList.toggle("hidden", !lab.hasReset);

  // Swap guide HTML and rebuild tabs
  guideContent.innerHTML = guideHtml;
  guideContent.scrollTop = 0;
  tabList.innerHTML = "";
  for (const panel of guideContent.querySelectorAll(".tab-panel")) {
    const id = panel.id.slice(6);
    const button = document.createElement("button");
    button.className = panel.classList.contains("active") ? "tab active" : "tab";
    button.dataset.tab = id;
    button.textContent =
      id === "overview"
        ? "Overview"
        : id === "submit"
        ? lab.hasCheck
          ? "Check & Submit"
          : "Submission"
        : "Part " + id.slice(4);
    tabList.append(button);
  }

  // Rebuild lab-specific terminal toolbar command chips
  terminalQuick.querySelectorAll(".lab-toolbar-chip").forEach((el) => el.remove());
  const sep = terminalQuick.querySelector(".toolbar-sep");
  const commands = [[`cd ${dir}`, `cd ${dir} && clear`]];
  if (lab.file) {
    for (const editor of ["nano", "vim"]) {
      commands.push([editor, `${editor} ${dir}/${lab.file}`]);
    }
  }
  for (const [label, cmd] of commands) {
    const button = document.createElement("button");
    button.className = "mini-btn cmd-chip lab-toolbar-chip";
    button.dataset.cmd = cmd;
    button.textContent = label;
    terminalQuick.insertBefore(button, sep);
  }
}

function switchTab(tabName) {
  tabList?.querySelectorAll(".tab").forEach((t) => {
    t.classList.toggle("active", t.getAttribute("data-tab") === tabName);
  });
  guideContent?.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${tabName}`);
  });
}

function appendCheckResult(container, item) {
  const card = document.createElement("div");
  card.className = `check-card ${item.passed ? "pass" : "fail"}`;

  const head = document.createElement("div");
  head.className = "check-card-head";

  const title = document.createElement("span");
  title.textContent = item.title;

  const badge = document.createElement("span");
  badge.className = "check-badge";
  badge.textContent = item.passed ? "PASS" : "FAIL";

  head.append(title, badge);
  card.append(head);

  if (item.detail) {
    const pre = document.createElement("pre");
    pre.textContent = item.detail;
    card.append(pre);
  }
  container.append(card);
}

function cancelActiveChecks() {
  checkRunId++;
  checksRunning = false;
  if (activeCheckAbort) {
    const controller = activeCheckAbort;
    activeCheckAbort = null;
    controller.abort();
  }
}

async function handleRunChecks() {
  if (!vm || !activeLab || checksRunning) return;
  const lab = activeLab;
  const myRunId = ++checkRunId;
  checksRunning = true;
  const abortController = new AbortController();
  activeCheckAbort = abortController;

  switchTab("submit");
  setControlsEnabled(false);

  const checkSummary = guideContent.querySelector("#check-summary");
  const checkResults = guideContent.querySelector("#check-results");
  if (checkSummary) {
    checkSummary.className = "check-summary muted";
    checkSummary.textContent = "Running all 5 lab checks inside Debian trixie…";
  }
  if (checkResults) checkResults.innerHTML = "";

  let completed = 0;
  let passed = 0;
  const showResult = (item) => {
    if (myRunId !== checkRunId || activeLab?.id !== lab.id) return;
    if (checkResults) appendCheckResult(checkResults, item);
    completed++;
    if (item.passed) passed++;
    if (checkSummary) checkSummary.textContent = `${completed} / 5 checks complete`;
  };

  try {
    const runChecks =
      lab.id === "act3"
        ? runActivity3Checks
        : lab.id === "act2"
        ? runActivity2Checks
        : lab.id === "act7"
        ? runActivity7Checks
        : lab.id === "act8"
        ? runActivity8Checks
        : runLabChecks;

    const { results } = await runChecks(vm, {
      signal: abortController.signal,
      onProgress: ({ current, total, label }) => {
        if (myRunId !== checkRunId || activeLab?.id !== lab.id) return;
        if (checkSummary) {
          checkSummary.textContent = `Running check ${current} of ${total}: ${label}…`;
        }
      },
      onResult: showResult,
    });
    if (myRunId !== checkRunId || activeLab?.id !== lab.id) return;
    for (const item of results.slice(completed)) showResult(item);
    if (checkSummary) {
      checkSummary.textContent = `${passed} / ${results.length} checks passed`;
      checkSummary.className =
        "check-summary " + (passed === results.length ? "all-pass" : "some-fail");
    }
  } catch (err) {
    if (myRunId !== checkRunId || activeLab?.id !== lab.id) return;
    if (checkSummary) {
      checkSummary.className = "check-summary some-fail";
      checkSummary.textContent = `Check failed: ${err?.message ?? err}`;
    }
  } finally {
    if (activeCheckAbort === abortController) {
      activeCheckAbort = null;
    }
    if (myRunId === checkRunId) {
      checksRunning = false;
      setControlsEnabled(Boolean(vm));
    }
  }
}

async function handleDownloadScript() {
  if (!vm || !activeLab?.file) return;
  const folder = activeLab.folder ?? activeLab.id;
  const file = activeLab.file;
  const status = guideContent.querySelector("#download-status");
  try {
    const result = await vm.exec("cat", [`/home/student/${folder}/${file}`], {
      user: "student",
    });
    if (result.exitCode !== 0) {
      throw new Error(result.stderr.trim() || "Save your script and try again.");
    }
    const url = URL.createObjectURL(new Blob([result.stdout], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    if (status) status.textContent = "Download started.";
  } catch (error) {
    if (status) status.textContent = error.message;
  }
}

function updateFontButtons() {
  if (btnFontDec) btnFontDec.disabled = currentFontSize <= FONT_MIN;
  if (btnFontInc) btnFontInc.disabled = currentFontSize >= FONT_MAX;
}

function setFontSize(nextSize) {
  const clamped = Math.min(FONT_MAX, Math.max(FONT_MIN, nextSize));
  if (clamped === currentFontSize) return;
  currentFontSize = clamped;
  localStorage.setItem(FONT_STORAGE_KEY, String(currentFontSize));
  if (term) term.options.fontSize = currentFontSize;
  updateFontButtons();
  requestAnimationFrame(() => syncTerminalSize());
}

function updateGuideFontButtons() {
  if (btnGuideFontDec) btnGuideFontDec.disabled = currentGuideFontSize <= GUIDE_FONT_MIN;
  if (btnGuideFontInc) btnGuideFontInc.disabled = currentGuideFontSize >= GUIDE_FONT_MAX;
}

function setGuideFontSize(nextSize) {
  const clamped = Math.min(GUIDE_FONT_MAX, Math.max(GUIDE_FONT_MIN, nextSize));
  currentGuideFontSize = clamped;
  localStorage.setItem(GUIDE_FONT_STORAGE_KEY, String(currentGuideFontSize));
  if (guideContent) {
    guideContent.style.setProperty("--guide-font-size", `${currentGuideFontSize}px`);
  }
  updateGuideFontButtons();
}

function computeBrowserFingerprint() {
  let webglRenderer = "unavailable";
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (gl) {
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      webglRenderer = dbg
        ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER);
    }
  } catch {
    // ignore WebGL errors
  }

  const info = {
    userAgent: navigator.userAgent,
    language: navigator.language,
    languages: (navigator.languages || []).join(", "),
    platform: navigator.userAgentData?.platform || navigator.platform || "unknown",
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || "unknown",
    screen: `${screen.width}x${screen.height} @${window.devicePixelRatio}x (${screen.colorDepth}-bit)`,
    hardwareConcurrency: navigator.hardwareConcurrency ?? "unknown",
    deviceMemoryGiB: navigator.deviceMemory ?? "unknown",
    webglRenderer,
    crossOriginIsolated: Boolean(globalThis.crossOriginIsolated),
    wasmJspi: typeof WebAssembly !== "undefined" && "Suspending" in WebAssembly,
  };

  const encoded = new TextEncoder().encode(JSON.stringify(info));
  const hash = Array.from(sha256(encoded))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return hash.slice(0, 32);
}

export function initWorkspace({
  workspaceRoot: root,
  onNavigateCatalog,
  onThemeChange,
  onStatusChange,
}) {
  workspaceRoot = root;
  onNavigateCatalogCb = onNavigateCatalog;
  onThemeChangeCb = onThemeChange;
  onStatusChangeCb = onStatusChange;

  workspaceRoot.innerHTML = workspaceHtml;

  statusDot = workspaceRoot.querySelector("#status-dot");
  statusText = workspaceRoot.querySelector("#status-text");
  banner = workspaceRoot.querySelector("#banner");
  brandTitle = workspaceRoot.querySelector(".brand h1");
  btnCheck = workspaceRoot.querySelector("#btn-check");
  btnResetLab = workspaceRoot.querySelector("#btn-reset-lab");
  btnRestart = workspaceRoot.querySelector("#btn-restart");
  btnResetDisk = workspaceRoot.querySelector("#btn-reset-disk");
  btnTheme = workspaceRoot.querySelector("#btn-theme");
  iconSun = workspaceRoot.querySelector("#icon-sun");
  iconMoon = workspaceRoot.querySelector("#icon-moon");
  btnFingerprint = workspaceRoot.querySelector("#btn-fingerprint");
  btnFontDec = workspaceRoot.querySelector("#btn-font-dec");
  btnFontInc = workspaceRoot.querySelector("#btn-font-inc");
  btnGuideFontDec = workspaceRoot.querySelector("#btn-guide-font-dec");
  btnGuideFontInc = workspaceRoot.querySelector("#btn-guide-font-inc");
  guideContent = workspaceRoot.querySelector(".guide-content");
  tabList = workspaceRoot.querySelector(".tab-list");
  terminalQuick = workspaceRoot.querySelector(".terminal-quick");
  terminalHost = workspaceRoot.querySelector("#terminal");
  fpDialog = workspaceRoot.querySelector("#fingerprint-dialog");
  fpHashEl = workspaceRoot.querySelector("#fp-hash");
  fpCopyBtn = workspaceRoot.querySelector("#fp-copy");
  fpCloseBtn = workspaceRoot.querySelector("#fp-close");
  fpStatus = workspaceRoot.querySelector("#fp-status");
  confirmDialog = workspaceRoot.querySelector("#confirm-dialog");
  confirmTitle = workspaceRoot.querySelector("#confirm-title");
  confirmBody = workspaceRoot.querySelector("#confirm-body");
  confirmCancel = workspaceRoot.querySelector("#confirm-cancel");
  confirmOk = workspaceRoot.querySelector("#confirm-ok");

  // Intercept "All labs" plain left-click to keep the VM alive via SPA routing
  const catalogLink = workspaceRoot.querySelector(".catalog-link");
  catalogLink?.addEventListener("click", (event) => {
    if (
      event.button !== 0 ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
    ) {
      return;
    }
    event.preventDefault();
    onNavigateCatalogCb?.();
  });

  // Route clipboard paste/copy cleanly through ghostty-web
  terminalHost.addEventListener(
    "paste",
    (event) => {
      const text = event.clipboardData?.getData("text/plain");
      if (!term || !text) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      term.paste(text);
    },
    true
  );

  terminalHost.addEventListener(
    "copy",
    (event) => {
      if (!term?.hasSelection() || !event.clipboardData) return;
      event.clipboardData.setData("text/plain", term.getSelection());
      event.preventDefault();
    },
    true
  );

  btnTheme?.addEventListener("click", () => {
    const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    applyTheme(next);
  });

  // Delegated click handlers inside workspace (handles dynamically swapped lab guides & toolbar chips)
  tabList?.addEventListener("click", (event) => {
    const tab = event.target.closest(".tab");
    if (!tab) return;
    switchTab(tab.getAttribute("data-tab"));
  });

  workspaceRoot.addEventListener("click", async (event) => {
    const chip = event.target.closest(".cmd-chip");
    if (chip) {
      if (!vm) return;
      const cmd = chip.getAttribute("data-cmd");
      if (cmd) {
        writeShell(cmd + "\n");
        term?.focus();
      }
      return;
    }

    const copyBtn = event.target.closest(".copy-btn");
    if (copyBtn) {
      const text = copyBtn.getAttribute("data-copy");
      if (!text) return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement("textarea");
          ta.value = text;
          ta.style.position = "fixed";
          ta.style.opacity = "0";
          document.body.append(ta);
          ta.select();
          document.execCommand("copy");
          ta.remove();
        }
        const prev = copyBtn.textContent;
        copyBtn.textContent = "Copied!";
        setTimeout(() => {
          copyBtn.textContent = prev;
        }, 1500);
      } catch {
        copyBtn.textContent = "Copy failed";
        setTimeout(() => {
          copyBtn.textContent = "Copy";
        }, 1500);
      }
      return;
    }

    if (event.target.closest("#btn-check-panel")) {
      handleRunChecks();
      return;
    }

    if (event.target.closest("#download-script")) {
      handleDownloadScript();
    }
  });

  btnCheck?.addEventListener("click", handleRunChecks);

  btnResetLab?.addEventListener("click", async () => {
    if (!vm || !activeLab) return;
    const labId = activeLab.id;
    const ok = await askConfirm({
      title: "Reset Lab Files?",
      body:
        labId === "act8"
          ? "This restores the Activity 8 starter script, checker, config, and input files. Changes to those files will be lost. Other files, including generated reports and logs, remain in place."
          : labId === "act7"
          ? "This restores ~/act7/daily-report.sh and ~/act7/data/servers.txt to the starter files, clears ~/act7/reports/ and ~/act7/logs/, and clears your user crontab.\n\nWarning: Any edits to daily-report.sh, generated reports, cron.log, and crontab entries will be permanently lost."
          : labId === "act3"
          ? "This will overwrite ~/act3/linux-sys-info.sh with the original starter file.\n\nWarning: Any edits you made to linux-sys-info.sh will be permanently lost. Other files outside ~/act3 (such as ~/.bashrc or editor configs) will not be affected."
          : labId === "act2"
          ? "This will overwrite ~/act2/create-workspace.sh with the original starter file.\n\nWarning: Any edits you made to create-workspace.sh will be permanently lost. Other files outside ~/act2 (such as ~/.bashrc or editor configs) will not be affected."
          : "This will overwrite ~/act1/file_detective.py and restore ~/act1/evidence/ back to the original starter files.\n\n" +
            "Warning: Any edits you made to file_detective.py or files inside ~/act1/evidence/ will be permanently lost. Other files outside ~/act1 (such as ~/.bashrc or editor configs) will not be affected.",
      confirmLabel: "Reset Lab Files",
    });
    if (!ok || !vm || activeLab?.id !== labId) return;

    btnResetLab.disabled = true;
    try {
      if (labId === "act8") {
        await resetActivity8(vm);
      } else if (labId === "act7") {
        await resetActivity7(vm);
      } else if (labId === "act3") {
        await resetActivity3(vm);
      } else if (labId === "act2") {
        await resetActivity2(vm);
      } else {
        await provisionLabFiles(vm, { force: true });
      }
      const checkSummary = guideContent.querySelector("#check-summary");
      const checkResults = guideContent.querySelector("#check-results");
      if (checkSummary) {
        checkSummary.textContent = "Lab files restored. Run the checks to evaluate your script.";
        checkSummary.className = "check-summary muted";
      }
      if (checkResults) checkResults.innerHTML = "";
      term?.focus();
    } catch (err) {
      showBanner(`Reset failed: ${err?.message ?? err}`);
    } finally {
      if (btnResetLab) btnResetLab.disabled = !vm || checksRunning;
    }
  });

  btnRestart?.addEventListener("click", async () => {
    cancelActiveChecks();
    const lab = activeLab;
    const kernel = await bootVm({ background: false, forceRestart: true });
    if (!kernel || !lab || activeLab?.id !== lab.id) return;
    try {
      if (lab.id === "act7") await ensureCronRunning(kernel);
      await startShellForLab(kernel, lab);
      if (activeLab?.id === lab.id) {
        setControlsEnabled(true);
        term?.focus();
      }
    } catch (err) {
      setStatus("error", "Boot failed");
      showBanner(`Failed to initialize lab shell:\n${err?.message ?? err}`);
      if (btnRestart) btnRestart.disabled = false;
    }
  });

  btnResetDisk?.addEventListener("click", async () => {
    if (isSnapshotMode()) {
      showBanner(
        "Cannot factory reset the shared disk while another tab owns it. Close the other lab tab and click Restart VM first."
      );
      return;
    }
    const ok = await askConfirm({
      title: "Factory Reset VM?",
      body:
        "This will completely wipe your browser's persistent Linux disk and reboot the VM from scratch.\n\n" +
        "Warning: ALL files, code, scripts, bash history, and editor configurations anywhere in the Linux environment will be permanently erased and cannot be recovered.",
      confirmLabel: "Factory Reset VM",
    });
    if (!ok) return;

    cancelActiveChecks();
    const lab = activeLab;
    setControlsEnabled(false);
    stopBootOutput();
    await closeShell();
    if (vm) {
      const oldVm = vm;
      vm = null;
      cronStartedForVm = null;
      await stopKernel(oldVm, { sync: false });
    }
    setStatus("booting", "Factory resetting VM disk…");
    const resetResults = await Promise.allSettled([
      resetDataDisk({ backend: "opfs" }),
      resetDataDisk({ backend: "idb" }),
    ]);
    for (const res of resetResults) {
      if (res.status === "rejected" && res.reason?.name !== "OpfsUnavailableError") {
        console.warn("resetDataDisk:", res.reason);
      }
    }
    const kernel = await bootVm({ background: false, forceRestart: true });
    if (!kernel || !lab || activeLab?.id !== lab.id) return;
    try {
      if (lab.id === "act7") await ensureCronRunning(kernel);
      await startShellForLab(kernel, lab);
      if (activeLab?.id === lab.id) {
        setControlsEnabled(true);
        term?.focus();
      }
    } catch (err) {
      setStatus("error", "Boot failed");
      showBanner(`Failed to initialize lab shell:\n${err?.message ?? err}`);
      if (btnRestart) btnRestart.disabled = false;
    }
  });

  // Font size controls
  btnFontDec?.addEventListener("click", () => setFontSize(currentFontSize - 1));
  btnFontInc?.addEventListener("click", () => setFontSize(currentFontSize + 1));
  updateFontButtons();

  setGuideFontSize(currentGuideFontSize);
  btnGuideFontDec?.addEventListener("click", () => setGuideFontSize(currentGuideFontSize - 1));
  btnGuideFontInc?.addEventListener("click", () => setGuideFontSize(currentGuideFontSize + 1));

  // Browser fingerprint modal
  btnFingerprint?.addEventListener("click", () => {
    fpHashEl.textContent = "Computing…";
    fpCopyBtn.disabled = true;
    fpStatus.textContent = "Press ESC to close";
    fpDialog.showModal();
    try {
      fpHashEl.textContent = computeBrowserFingerprint();
      fpCopyBtn.disabled = false;
    } catch (error) {
      console.error("Failed to compute browser fingerprint", error);
      fpHashEl.textContent = "Unable to compute fingerprint.";
    }
  });

  fpCopyBtn?.addEventListener("click", async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(fpHashEl.textContent);
      } else {
        const selection = window.getSelection();
        const range = document.createRange();
        range.selectNodeContents(fpHashEl);
        selection.removeAllRanges();
        selection.addRange(range);
        const copied = document.execCommand("copy");
        selection.removeAllRanges();
        if (!copied) throw new Error("Copy failed");
      }
      fpStatus.textContent = "Copied!";
      setTimeout(() => {
        fpStatus.textContent = "Press ESC to close";
      }, 1500);
    } catch {
      fpStatus.textContent = "Copy failed. Select the fingerprint to copy it.";
    }
  });

  fpCloseBtn?.addEventListener("click", () => {
    fpDialog.close();
  });

  // Draggable split-pane resizer
  const guidePane = workspaceRoot.querySelector(".guide-pane");
  const resizer = workspaceRoot.querySelector("#pane-resizer");
  if (guidePane && resizer) {
    let dragging = false;
    let rafId = 0;

    const applyWidth = (clientX) => {
      const minW = window.innerWidth / 3;
      const maxW = window.innerWidth / 2;
      const clamped = Math.min(maxW, Math.max(minW, clientX));
      guidePane.style.width = `${clamped}px`;
      if (!rafId) {
        rafId = requestAnimationFrame(() => {
          rafId = 0;
          syncTerminalSize();
        });
      }
    };

    resizer.addEventListener("pointerdown", (e) => {
      dragging = true;
      resizer.classList.add("dragging");
      document.body.classList.add("resizing");
      resizer.setPointerCapture(e.pointerId);
      applyWidth(e.clientX);
    });

    resizer.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      applyWidth(e.clientX);
    });

    const endDrag = (e) => {
      if (!dragging) return;
      dragging = false;
      resizer.classList.remove("dragging");
      document.body.classList.remove("resizing");
      if (resizer.hasPointerCapture(e.pointerId)) {
        resizer.releasePointerCapture(e.pointerId);
      }
      syncTerminalSize();
    };

    resizer.addEventListener("pointerup", endDrag);
    resizer.addEventListener("pointercancel", endDrag);
  }

  window.addEventListener("resize", syncTerminalSize);

  document.addEventListener("visibilitychange", () => {
    if (!unloading && document.visibilityState === "hidden" && vm && !isSnapshotMode()) {
      vm.sync().catch(() => {});
    }
  });

  // Cleanly stop the worker/WASM VM when the tab actually closes or navigates away externally
  window.addEventListener("pagehide", () => {
    unloading = true;
    bootEpoch++;
    cancelActiveChecks();
    try {
      lockChannel?.close();
    } catch {
      // ignore close errors
    }
    if (vm) {
      const oldVm = vm;
      vm = null;
      shell = null;
      oldVm.stop().catch(() => {});
    }
    releaseHeldDiskLock();
  });
}

export function prebootInBackground() {
  if (activeLab !== null || vm || bootPromise) return;
  bootVm({ background: true }).catch(() => {});
}

export async function enterLab(lab) {
  const mySeq = ++routeSeq;
  cancelActiveChecks();
  activeLab = lab;

  const guideHtml = await loadGuideHtml(lab.id);
  if (mySeq !== routeSeq || activeLab?.id !== lab.id) return;

  renderLabUi(lab, guideHtml);
  setControlsEnabled(false);

  // Restore any existing VM status text into the workspace topbar
  if (vmStatusText) {
    if (statusDot) statusDot.className = `brand-dot ${vmStatusState}`;
    if (statusText) statusText.textContent = vmStatusText;
  }

  await ensureTerminalMounted();
  if (mySeq !== routeSeq || activeLab?.id !== lab.id) return;
  requestAnimationFrame(() => syncTerminalSize());

  const kernel = await bootVm({ background: false });
  if (!kernel || mySeq !== routeSeq || activeLab?.id !== lab.id) return;

  try {
    if (lab.id === "act7") {
      await ensureCronRunning(kernel);
      if (mySeq !== routeSeq || activeLab?.id !== lab.id) return;
    }

    if (shell && lastShellLabId === lab.id) {
      // Returning to the same lab: keep existing PTY & scrollback intact
      requestAnimationFrame(() => {
        syncTerminalSize();
        term?.focus();
      });
    } else {
      setStatus("booting", "Switching workspace…");
      await startShellForLab(kernel, lab);
      if (mySeq !== routeSeq || activeLab?.id !== lab.id) return;
      setStatus("ready", readyStatusLabel || "Ready");
      requestAnimationFrame(() => {
        syncTerminalSize();
        term?.focus();
      });
    }

    setControlsEnabled(true);
  } catch (err) {
    if (mySeq !== routeSeq || activeLab?.id !== lab.id) return;
    console.error(err);
    setStatus("error", "Lab switch failed");
    showBanner(`Failed to open Activity ${lab.id.slice(3)}:\n${err?.message ?? err}`);
    if (btnRestart) btnRestart.disabled = false;
  }
}

export function leaveLab() {
  routeSeq++;
  cancelActiveChecks();
  activeLab = null;

  if (confirmDialog?.open) confirmDialog.close();
  if (fpDialog?.open) fpDialog.close();

  // Flush any recent edits to OPFS while returning to the catalog
  if (vm && !isSnapshotMode()) {
    vm.sync().catch(() => {});
  }
}
