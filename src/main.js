const { lab: labId, folder, file } = document.body.dataset;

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
import { runActivity3Checks } from "./lab-act3.js";
import { runActivity2Checks } from "./lab-act2.js";
import { provisionLabFiles, runLabChecks } from "./lab-act1.js";

import imageVersion from "../scripts/image-version?raw";

const DISTRO_URL = import.meta.env.VITE_DISTRO_URL ?? `/distros/debian-${imageVersion.trim()}.erofs`;
const DISK_LOCK_NAME = "cprg217-unkernel-data-disk";
let diskLock = null;

function acquireDiskLock() {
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

function isSnapshotMode() {
  return Boolean(diskLock && !diskLock.persistent);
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

const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const banner = document.getElementById("banner");

const btnCheck = document.getElementById("btn-check");
const btnCheckPanel = document.getElementById("btn-check-panel");
const btnResetLab = document.getElementById("btn-reset-lab");
const btnRestart = document.getElementById("btn-restart");
const btnResetDisk = document.getElementById("btn-reset-disk");
const btnTheme = document.getElementById("btn-theme");
const iconSun = document.getElementById("icon-sun");
const iconMoon = document.getElementById("icon-moon");
const btnFingerprint = document.getElementById("btn-fingerprint");
const btnFontDec = document.getElementById("btn-font-dec");
const btnFontInc = document.getElementById("btn-font-inc");
const btnGuideFontDec = document.getElementById("btn-guide-font-dec");
const btnGuideFontInc = document.getElementById("btn-guide-font-inc");
const guideContent = document.querySelector(".guide-content");

const fpDialog = document.getElementById("fingerprint-dialog");
const fpHashEl = document.getElementById("fp-hash");
const fpCopyBtn = document.getElementById("fp-copy");
const fpCloseBtn = document.getElementById("fp-close");
const fpStatus = document.getElementById("fp-status");

const checkSummary = document.getElementById("check-summary");
const checkResults = document.getElementById("check-results");

const confirmDialog = document.getElementById("confirm-dialog");
const confirmTitle = document.getElementById("confirm-title");
const confirmBody = document.getElementById("confirm-body");
const confirmCancel = document.getElementById("confirm-cancel");
const confirmOk = document.getElementById("confirm-ok");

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

const FONT_DEFAULT = 14;
const FONT_MIN = 10;
const FONT_MAX = FONT_DEFAULT + 6; // 6 levels bigger than default (14..20)
const FONT_STORAGE_KEY = "unkernel-lab-font-size";
let currentFontSize = Math.min(
  FONT_MAX,
  Math.max(FONT_MIN, Number(localStorage.getItem(FONT_STORAGE_KEY)) || FONT_DEFAULT)
);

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

// Theme toggle (defaults to dark)
const THEME_STORAGE_KEY = "unkernel-lab-theme";
const initialTheme = localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
const terminalHost = document.getElementById("terminal");

const ghosttyReady = initGhostty();

let vm = null;
let shell = null;
let term = null;
let fitAddon = null;
let termInputDisposable = null;
let termResizeDisposable = null;
let bootOutputUnsub = null;

// The terminal's container-level paste handler sends raw text, bypassing
// bracketed paste. Route all clipboard pastes through the terminal API.
terminalHost.addEventListener("paste", (event) => {
  const text = event.clipboardData?.getData("text/plain");
  if (!term || !text) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  term.paste(text);
}, true);

terminalHost.addEventListener("copy", (event) => {
  if (!term?.hasSelection() || !event.clipboardData) return;
  event.clipboardData.setData("text/plain", term.getSelection());
  event.preventDefault();
}, true);

function syncTerminalSize() {
  if (!fitAddon || !term) return;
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
    fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
    theme: palette,
  });
  fitAddon = new FitAddon();
  term.loadAddon(fitAddon);
  term.open(terminalHost);
  fitAddon.fit();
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

  if (shell) {
    shell.resize(term.cols, term.rows);
  }
}

function writeShell(data) {
  if (shell) {
    shell.write(data).catch((error) => console.error("Terminal input failed:", error));
  }
}

async function startShell(kernel, { initial = false } = {}) {
  const pty = await kernel.spawn("/bin/bash", ["--login", "-i"], {
    user: "student",
    cols: term.cols,
    rows: term.rows,
  });
  if (vm !== kernel) {
    await pty.close();
    return;
  }
  stopBootOutput();
  shell = pty;
  const outputDone = pty.output.pipeTo(new WritableStream({
    write(bytes) {
      if (vm !== kernel || shell !== pty) return;
      if (term) term.write(bytes);
    },
  }));
  outputDone.catch((error) => console.error("Terminal output failed:", error));
  pty.ended.then(async () => {
    if (vm !== kernel || shell !== pty) return;
    shell = null;
    term.writeln("\r\n[session ended — restarting shell]");
    try {
      await startShell(kernel);
    } catch (error) {
      if (vm === kernel) {
        setStatus("error", "Terminal stopped");
        showBanner(`Failed to restart terminal: ${error?.message ?? error}`);
      }
    }
  }).catch((error) => {
    if (vm === kernel && shell === pty) {
      shell = null;
      setStatus("error", "Terminal stopped");
      showBanner(`Terminal connection failed: ${error?.message ?? error}`);
    }
  });
  if (initial) await pty.write(`mkdir -p ~/${folder} && cd ~/${folder} && ls -la\n`);
}

function applyTheme(theme) {
  const name = theme === "light" ? "light" : "dark";
  const isLight = name === "light";
  document.documentElement.dataset.theme = name;
  iconSun.classList.toggle("hidden", isLight);
  iconMoon.classList.toggle("hidden", !isLight);
  btnTheme.title = isLight ? "Switch to dark mode" : "Switch to light mode";
  localStorage.setItem(THEME_STORAGE_KEY, name);
  terminalHost.classList.toggle("terminal-light", isLight);
}

applyTheme(initialTheme);

btnTheme.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(next);
});

function setStatus(state, text) {
  statusDot.className = `brand-dot ${state}`;
  statusText.textContent = text;
}

function showBanner(msg) {
  banner.textContent = msg;
  banner.classList.remove("hidden");
}

function hideBanner() {
  banner.classList.add("hidden");
}

const downloadScript = document.getElementById("download-script");
downloadScript?.addEventListener("click", async () => {
  const status = document.getElementById("download-status");
  try {
    const result = await vm.exec("cat", [`/home/student/${folder}/${file}`], { user: "student" });
    if (result.exitCode !== 0) throw new Error(result.stderr.trim() || "Save your script and try again.");
    const url = URL.createObjectURL(new Blob([result.stdout], { type: "text/plain" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = file;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    status.textContent = "Download started.";
  } catch (error) {
    status.textContent = error.message;
  }
});

function setControlsEnabled(enabled) {
  if (downloadScript) downloadScript.disabled = !enabled;
  if (btnCheck) btnCheck.disabled = !enabled;
  if (btnCheckPanel) btnCheckPanel.disabled = !enabled;
  if (btnResetLab) btnResetLab.disabled = !enabled;
  const snapshot = isSnapshotMode();
  btnResetDisk.disabled = !enabled || snapshot;
  btnResetDisk.title = snapshot
    ? "Another tab owns the persistent disk. Close the other tab and click Restart VM first."
    : "";
  btnRestart.disabled = !enabled;
}

function switchTab(tabName) {
  document.querySelectorAll(".tab").forEach((t) => {
    t.classList.toggle("active", t.getAttribute("data-tab") === tabName);
  });
  document.querySelectorAll(".tab-panel").forEach((p) => {
    p.classList.toggle("active", p.id === `panel-${tabName}`);
  });
}

document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    switchTab(tab.getAttribute("data-tab"));
  });
});

function appendCheckResult(item) {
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
  checkResults.append(card);
}

async function handleRunChecks() {
  if (!vm) return;
  switchTab("submit");
  btnCheck.disabled = true;
  btnCheckPanel.disabled = true;
  if (btnResetLab) btnResetLab.disabled = true;
  btnRestart.disabled = true;
  btnResetDisk.disabled = true;
  checkSummary.className = "check-summary muted";
  checkSummary.textContent = "Running all 5 lab checks inside Debian trixie…";
  checkResults.innerHTML = "";

  let completed = 0;
  let passed = 0;
  const showResult = (item) => {
    appendCheckResult(item);
    completed++;
    if (item.passed) passed++;
    checkSummary.textContent = `${completed} / 5 checks complete`;
  };

  try {
    const runChecks = labId === "act3" ? runActivity3Checks :
      labId === "act2" ? runActivity2Checks :
      labId === "act7" ? runActivity7Checks :
      labId === "act8" ? runActivity8Checks : runLabChecks;
    const { results } = await runChecks(vm, {
      onProgress: ({ current, total, label }) => {
        checkSummary.textContent = `Running check ${current} of ${total}: ${label}…`;
      },
      onResult: showResult,
    });
    for (const item of results.slice(completed)) showResult(item);
    checkSummary.textContent = `${passed} / ${results.length} checks passed`;
    checkSummary.className = "check-summary " + (passed === results.length ? "all-pass" : "some-fail");
  } catch (err) {
    checkSummary.className = "check-summary some-fail";
    checkSummary.textContent = `Check failed: ${err?.message ?? err}`;
  } finally {
    btnCheck.disabled = false;
    btnCheckPanel.disabled = false;
    if (btnResetLab) btnResetLab.disabled = false;
    btnRestart.disabled = false;
    btnResetDisk.disabled = isSnapshotMode();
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
    // Normalize bare LF to CRLF and render kernel boot log in dim grey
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

document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "hidden" && vm && !isSnapshotMode()) {
    vm.sync().catch(() => {});
  }
});

async function boot() {
  hideBanner();
  setControlsEnabled(false);

  stopBootOutput();
  if (vm) {
    const oldVm = vm;
    vm = null;
    shell = null;
    await stopKernel(oldVm, { sync: true });
  }

  const t0 = performance.now();
  const useWorker = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
  setStatus("booting", "Checking browser support…");

  const bootMsg = "\x1b[90m[lab] Loading unkernel.wasm + Debian trixie image…\x1b[0m\r\n";
  const termReady = ghosttyReady.then(() => {
    mountTerminal();
    term.write(bootMsg);
  });

  const [support, acquiredLock] = await Promise.all([
    checkSupport(),
    useWorker && !diskLock?.persistent ? acquireDiskLock() : Promise.resolve(diskLock),
  ]);
  diskLock = acquiredLock;

  if (!support.ok) {
    await termReady.catch(() => {});
    setStatus("error", "Unsupported browser");
    showBanner(
      "Your browser is missing required WebAssembly features (such as JSPI):\n" +
        support.problems.join("\n")
    );
    return;
  }

  setStatus("booting", `Booting Debian trixie (${useWorker ? "worker" : "main"})…`);

  try {
    const diskMode = !useWorker || diskLock?.persistent ? "persistent" : "snapshot";
    const diskBackend = useWorker && diskMode === "persistent"
      ? await resolveDiskBackend()
      : null;
    const disks = diskBackend
      ? [{ kind: "data", template: "bundled", mode: "persistent", backend: diskBackend }]
      : undefined;

    const [kernel] = await Promise.all([
      createKernel({
        distro: DISTRO_URL,
        worker: useWorker,
        disks,
        onProgress: (p) => {
          setStatus("booting", `Stage: ${p.stage}…`);
        },
      }),
      termReady,
    ]);
    vm = kernel;
    attachBootOutput(vm);

    setStatus("booting", "Waiting for Linux shell…");
    const startupTasks = [startShell(vm, { initial: true })];
    if (labId === "act7") {
      startupTasks.push(
        vm.exec("/usr/sbin/cron", [], { user: "root" }).then((daemon) => {
          if (daemon.exitCode !== 0) throw new Error(daemon.stderr || "Could not start cron");
        })
      );
    }
    await Promise.all(startupTasks);

    const elapsed = Math.round(performance.now() - t0);
    const modeLabel = useWorker
      ? (diskMode === "snapshot"
          ? "Worker · Snapshot"
          : `Worker · ${diskBackend === "opfs" ? "OPFS" : "IDB"}`)
      : "Main";
    setStatus("ready", `Ready (${elapsed} ms · ${modeLabel})`);
    setControlsEnabled(true);
    if (useWorker && diskMode === "snapshot") {
      showBanner(
        "Another browser tab already owns the saved Linux disk. This tab is running in temporary snapshot mode — changes here will not be saved. Close the other tab and click Restart VM to use your persistent disk."
      );
    }

    const runningVm = vm;
    runningVm.exited.then(({ code, kind }) => {
      if (vm !== runningVm) return;
      setStatus("error", `VM exited (${kind}, code ${code})`);
      term.writeln(`\r\n\x1b[33m[lab] VM exited: ${kind} (code ${code})\x1b[0m`);
    });
  } catch (err) {
    console.error(err);
    setStatus("error", "Boot failed");
    btnRestart.disabled = false;
    btnResetDisk.disabled = isSnapshotMode();
    const msg = err?.message ?? String(err);
    const hint = msg.includes("Structure needs cleaning")
      ? "\n\nYour browser's saved Linux disk is out of sync with the updated lab image. Click 'Factory Reset VM' in the top bar to reinitialize it."
      : "";
    showBanner(`Failed to boot Debian trixie VM:\n${msg}${hint}`);
  }
}

window.addEventListener("resize", syncTerminalSize);

// Terminal font size controls
function updateFontButtons() {
  btnFontDec.disabled = currentFontSize <= FONT_MIN;
  btnFontInc.disabled = currentFontSize >= FONT_MAX;
}

function setFontSize(nextSize) {
  const clamped = Math.min(FONT_MAX, Math.max(FONT_MIN, nextSize));
  if (clamped === currentFontSize) return;
  currentFontSize = clamped;
  localStorage.setItem(FONT_STORAGE_KEY, String(currentFontSize));
  term.options.fontSize = currentFontSize;
  updateFontButtons();
  requestAnimationFrame(() => syncTerminalSize());
}

btnFontDec.addEventListener("click", () => setFontSize(currentFontSize - 1));
btnFontInc.addEventListener("click", () => setFontSize(currentFontSize + 1));
updateFontButtons();

// Left-pane lab doc font size controls (same 6-level increase cap)
const GUIDE_FONT_DEFAULT = 14;
const GUIDE_FONT_MIN = 10;
const GUIDE_FONT_MAX = GUIDE_FONT_DEFAULT + 6; // 14..20
const GUIDE_FONT_STORAGE_KEY = "unkernel-lab-guide-font-size";
let currentGuideFontSize = Math.min(
  GUIDE_FONT_MAX,
  Math.max(GUIDE_FONT_MIN, Number(localStorage.getItem(GUIDE_FONT_STORAGE_KEY)) || GUIDE_FONT_DEFAULT)
);

function updateGuideFontButtons() {
  btnGuideFontDec.disabled = currentGuideFontSize <= GUIDE_FONT_MIN;
  btnGuideFontInc.disabled = currentGuideFontSize >= GUIDE_FONT_MAX;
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

setGuideFontSize(currentGuideFontSize);
btnGuideFontDec.addEventListener("click", () => setGuideFontSize(currentGuideFontSize - 1));
btnGuideFontInc.addEventListener("click", () => setGuideFontSize(currentGuideFontSize + 1));

// Browser fingerprint modal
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

btnFingerprint.addEventListener("click", () => {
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

fpCopyBtn.addEventListener("click", async () => {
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

fpCloseBtn.addEventListener("click", () => {
  fpDialog.close();
});

// Draggable split-pane resizer (clamped between 1/3 and 1/2 of viewport width)
const guidePane = document.querySelector(".guide-pane");
const resizer = document.getElementById("pane-resizer");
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

document.querySelectorAll(".copy-btn").forEach((btn) => {
  btn.addEventListener("click", async () => {
    const text = btn.getAttribute("data-copy");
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
      const prev = btn.textContent;
      btn.textContent = "Copied!";
      setTimeout(() => {
        btn.textContent = prev;
      }, 1500);
    } catch {
      btn.textContent = "Copy failed";
      setTimeout(() => {
        btn.textContent = "Copy";
      }, 1500);
    }
  });
});

document.querySelectorAll(".cmd-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!vm) return;
    const cmd = btn.getAttribute("data-cmd");
    if (cmd) {
      writeShell(cmd + "\n");
      term.focus();
    }
  });
});

btnCheck?.addEventListener("click", handleRunChecks);
btnCheckPanel?.addEventListener("click", handleRunChecks);

btnResetLab?.addEventListener("click", async () => {
  if (!vm) return;
  const ok = await askConfirm({
    title: "Reset Lab Files?",
    body: labId === "act8"
      ? "This restores the Activity 8 starter script, checker, config, and input files. Changes to those files will be lost. Other files, including generated reports and logs, remain in place."
      : labId === "act7"
      ? "This restores ~/act7/daily-report.sh and ~/act7/data/servers.txt to the starter files, clears ~/act7/reports/ and ~/act7/logs/, and clears your user crontab.\n\nWarning: Any edits to daily-report.sh, generated reports, cron.log, and crontab entries will be permanently lost."
      : "This will overwrite ~/act1/file_detective.py and restore ~/act1/evidence/ back to the original starter files.\n\n" +
      "Warning: Any edits you made to file_detective.py or files inside ~/act1/evidence/ will be permanently lost. Other files outside ~/act1 (such as ~/.bashrc or editor configs) will not be affected.",
    confirmLabel: "Reset Lab Files",
  });
  if (!ok) return;

  btnResetLab.disabled = true;
  try {
    if (labId === "act8") {
      await resetActivity8(vm);
    } else if (labId === "act7") {
      await resetActivity7(vm);
    } else {
      await provisionLabFiles(vm, { force: true });
    }
    checkSummary.textContent = "Lab files restored. Run the checks to evaluate your script.";
    checkSummary.className = "check-summary muted";
    checkResults.innerHTML = "";
    term.focus();
  } catch (err) {
    showBanner(`Reset failed: ${err?.message ?? err}`);
  } finally {
    btnResetLab.disabled = false;
  }
});

btnRestart.addEventListener("click", () => {
  boot();
});

btnResetDisk.addEventListener("click", async () => {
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

  setControlsEnabled(false);
  stopBootOutput();
  if (vm) {
    const oldVm = vm;
    vm = null;
    shell = null;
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
  boot();
});

boot();
