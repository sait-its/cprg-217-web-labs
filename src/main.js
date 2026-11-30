import "./style.css";

import { FitAddon, init as initGhostty, Terminal } from "ghostty-web";
import { checkSupport, createKernel, resetDataDisk } from "unkernel/web";
import { LAB_DIR, provisionLabFiles, runLabChecks } from "./lab-act1.js";

const DISTRO_URL = "/distros/debian-trixie.erofs";

const statusDot = document.getElementById("status-dot");
const statusText = document.getElementById("status-text");
const banner = document.getElementById("banner");

const btnCheck = document.getElementById("btn-check");
const btnCheckPanel = document.getElementById("btn-check-panel");
const btnResetLab = document.getElementById("btn-reset-lab");
const btnRestart = document.getElementById("btn-restart");
const btnResetDisk = document.getElementById("btn-reset-disk");
const btnFingerprint = document.getElementById("btn-fingerprint");
const btnFontDec = document.getElementById("btn-font-dec");
const btnFontInc = document.getElementById("btn-font-inc");

const fpDialog = document.getElementById("fingerprint-dialog");
const fpHashEl = document.getElementById("fp-hash");
const fpDetailsEl = document.getElementById("fp-details");
const fpCopyBtn = document.getElementById("fp-copy");
const fpCloseBtn = document.getElementById("fp-close");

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

const FONT_MIN = 10;
const FONT_MAX = 28;
const FONT_STORAGE_KEY = "unkernel-lab-font-size";
let currentFontSize = Math.min(
  FONT_MAX,
  Math.max(FONT_MIN, Number(localStorage.getItem(FONT_STORAGE_KEY)) || 14)
);

await initGhostty();

const term = new Terminal({
  cursorBlink: true,
  fontSize: currentFontSize,
  fontFamily: 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
  theme: {
    background: "#090c10",
    foreground: "#e6edf3",
    cursor: "#3fb950",
  },
});
const fitAddon = new FitAddon();
term.loadAddon(fitAddon);
term.open(document.getElementById("terminal"));
fitAddon.fit();
if (typeof fitAddon.observeResize === "function") {
  fitAddon.observeResize();
}

let vm = null;
let termInputDisposable = null;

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

function setControlsEnabled(enabled) {
  btnCheck.disabled = !enabled;
  btnCheckPanel.disabled = !enabled;
  btnResetLab.disabled = !enabled;
  btnResetDisk.disabled = !enabled;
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

function renderCheckResults(results) {
  const passed = results.filter((r) => r.passed).length;
  const total = results.length;
  checkSummary.textContent = `${passed} / ${total} checks passed`;
  checkSummary.className =
    "check-summary " + (passed === total ? "all-pass" : "some-fail");

  checkResults.innerHTML = "";
  for (const item of results) {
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
}

async function handleRunChecks() {
  if (!vm) return;
  switchTab("submit");
  btnCheck.disabled = true;
  btnCheckPanel.disabled = true;
  checkSummary.className = "check-summary muted";
  checkSummary.textContent = "Running all 5 lab checks inside Debian trixie…";
  checkResults.innerHTML = "";

  try {
    const { results } = await runLabChecks(vm);
    renderCheckResults(results);
  } catch (err) {
    checkSummary.className = "check-summary some-fail";
    checkSummary.textContent = `Check failed: ${err?.message ?? err}`;
  } finally {
    btnCheck.disabled = false;
    btnCheckPanel.disabled = false;
  }
}

async function boot() {
  hideBanner();
  setControlsEnabled(false);

  if (vm) {
    try {
      await vm.stop();
    } catch {
      // ignore stop errors
    }
    vm = null;
  }
  if (termInputDisposable) {
    termInputDisposable.dispose();
    termInputDisposable = null;
  }

  term.reset();
  setStatus("booting", "Checking browser support…");

  const support = await checkSupport();
  if (!support.ok) {
    setStatus("error", "Unsupported browser");
    showBanner(
      "Your browser is missing required WebAssembly features (such as JSPI):\n" +
        support.problems.join("\n")
    );
    return;
  }

  const t0 = performance.now();
  const useWorker = typeof crossOriginIsolated !== "undefined" && crossOriginIsolated;
  setStatus("booting", `Booting Debian trixie (${useWorker ? "worker" : "main"})…`);
  term.writeln("\x1b[90m[lab] Loading unkernel.wasm + Debian trixie image…\x1b[0m");

  try {
    vm = await createKernel({
      distro: DISTRO_URL,
      worker: useWorker,
      disks: useWorker ? [{ kind: "data", template: "bundled" }] : undefined,
      onProgress: (p) => {
        setStatus("booting", `Stage: ${p.stage}…`);
      },
    });

    vm.resize(term.cols, term.rows);
    vm.onOutput((bytes) => term.write(bytes));
    termInputDisposable = term.onData((data) => {
      if (vm) vm.write(data);
    });

    setStatus("booting", "Waiting for Linux shell…");
    await vm.exec("true", [], { user: "student" });

    const elapsed = Math.round(performance.now() - t0);
    setStatus("ready", `Ready (${elapsed} ms · ${useWorker ? "Worker" : "Main"})`);
    setControlsEnabled(true);

    // Move interactive shell into ~/act1 (files are baked into the EROFS image)
    vm.write("cd ~/act1 && ls -la\n");

    vm.exited.then(({ code, kind }) => {
      setStatus("error", `VM exited (${kind}, code ${code})`);
      term.writeln(`\r\n\x1b[33m[lab] VM exited: ${kind} (code ${code})\x1b[0m`);
    });
  } catch (err) {
    console.error(err);
    setStatus("error", "Boot failed");
    showBanner(`Failed to boot Debian trixie VM:\n${err?.message ?? err}`);
  }
}

function syncTerminalSize() {
  fitAddon.fit();
  if (vm) {
    vm.resize(term.cols, term.rows);
  }
}

if (typeof term.onResize === "function") {
  term.onResize(({ cols, rows }) => {
    if (vm) vm.resize(cols, rows);
  });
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

// Browser fingerprint modal
async function computeBrowserFingerprint() {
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
  const digest = await crypto.subtle.digest("SHA-256", encoded);
  const hash = Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");

  return { hash, info };
}

btnFingerprint.addEventListener("click", async () => {
  fpHashEl.textContent = "Computing…";
  fpDetailsEl.textContent = "";
  fpCopyBtn.textContent = "Copy";
  fpDialog.showModal();
  const { hash, info } = await computeBrowserFingerprint();
  fpHashEl.textContent = hash;
  fpDetailsEl.textContent = Object.entries(info)
    .map(([k, v]) => `${k}: ${v}`)
    .join("\n");
});

fpCopyBtn.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(fpHashEl.textContent);
    fpCopyBtn.textContent = "Copied!";
    setTimeout(() => {
      fpCopyBtn.textContent = "Copy";
    }, 1500);
  } catch {
    fpCopyBtn.textContent = "Failed";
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

document.querySelectorAll(".cmd-chip").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!vm) return;
    const cmd = btn.getAttribute("data-cmd");
    if (cmd) {
      vm.write(cmd + "\n");
      term.focus();
    }
  });
});

btnCheck.addEventListener("click", handleRunChecks);
btnCheckPanel.addEventListener("click", handleRunChecks);

btnResetLab.addEventListener("click", async () => {
  if (!vm) return;
  const ok = await askConfirm({
    title: "Reset Lab Files?",
    body:
      "This will overwrite ~/act1/file_detective.py and restore ~/act1/evidence/ back to the original starter files.\n\n" +
      "Warning: Any edits you made to file_detective.py or files inside ~/act1/evidence/ will be permanently lost. Other files outside ~/act1 (such as ~/.bashrc or editor configs) will not be affected.",
    confirmLabel: "Reset Lab Files",
  });
  if (!ok) return;

  btnResetLab.disabled = true;
  try {
    await provisionLabFiles(vm, { force: true });
    vm.write("cd ~/act1 && echo '[lab] Restored starter file_detective.py and evidence/'\n");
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
  const ok = await askConfirm({
    title: "Factory Reset VM?",
    body:
      "This will completely wipe your browser's persistent Linux disk and reboot the VM from scratch.\n\n" +
      "Warning: ALL files, code, scripts, bash history, and editor configurations anywhere in the Linux environment will be permanently erased and cannot be recovered.",
    confirmLabel: "Factory Reset VM",
  });
  if (!ok) return;

  if (vm) {
    try {
      await vm.stop();
    } catch {
      // ignore
    }
    vm = null;
  }
  setStatus("booting", "Factory resetting VM disk…");
  try {
    await resetDataDisk();
  } catch (err) {
    console.warn("resetDataDisk:", err);
  }
  boot();
});

boot();
