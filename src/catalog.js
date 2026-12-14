import "./style.css";

// The container supplies this text at startup; static/dev deployments may omit it.
fetch("/server-name.txt", { cache: "no-store" })
  .then((response) =>
    response.ok && response.headers.get("content-type")?.startsWith("text/plain")
      ? response.text()
      : ""
  )
  .then((name) => {
    const element = document.getElementById("server-name");
    if (element && name.trim()) {
      element.textContent = `Served by: ${name.trim()}`;
      element.hidden = false;
    }
  })
  .catch(() => {});

const CATALOG_TITLE = "CPRG217 · Scripting labs";
const THEME_STORAGE_KEY = "unkernel-lab-theme";

const labs = [
  { id: "act1", title: "Python File Processing", description: "Inspect files and identify duplicate evidence using Python and MD5 hashes.", file: "file_detective.py", hasCheck: true, hasReset: true },
  { id: "act2", title: "Project Workspace Builder", description: "Write and test a Bash script that creates project folders and protects existing work.", file: "create-workspace.sh", hasCheck: true, hasReset: true },
  { id: "act3", title: "Linux System Information Collector", description: "Use shell scripts to inspect CPU, memory, disk usage and local accounts.", file: "linux-sys-info.sh", hasCheck: true, hasReset: true },
  { id: "act7", title: "Scheduled System Reporting", description: "Schedule a Bash report with cron and diagnose failures using its logs.", file: "daily-report.sh", hasCheck: true, hasReset: true },
  { id: "act8", title: "Broken Automation Rescue", description: "Repair a Python reporting script and verify five fixes with the supplied checker.", file: "report_runner.py", hasCheck: true, hasReset: true },
];

const catalogView = document.getElementById("catalog-view");
const workspaceView = document.getElementById("workspace-view");
const catalogVmStatus = document.getElementById("catalog-vm-status");
const catalogStatusDot = document.getElementById("catalog-status-dot");
const catalogStatusText = document.getElementById("catalog-status-text");
const themeButton = document.getElementById("catalog-theme");
const catalogSun = document.getElementById("catalog-sun");
const catalogMoon = document.getElementById("catalog-moon");

let mainModule = null;
let mainPromise = null;

function getLabFromLocation() {
  const id = new URLSearchParams(location.search).get("lab");
  return labs.find((lab) => lab.id === id) ?? null;
}

function updateCatalogThemeButton(theme) {
  const isLight = theme === "light";
  catalogSun?.classList.toggle("hidden", isLight);
  catalogMoon?.classList.toggle("hidden", !isLight);
  if (themeButton) {
    themeButton.title = isLight ? "Switch to dark mode" : "Switch to light mode";
    themeButton.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
  }
}

function updateCatalogVmStatus(state, text) {
  if (!catalogVmStatus || !catalogStatusDot || !catalogStatusText) return;
  if (!text) {
    catalogVmStatus.hidden = true;
    return;
  }
  catalogStatusDot.className = `brand-dot ${state}`;
  catalogStatusText.textContent = text;
  catalogVmStatus.hidden = false;
}

const initialTheme = localStorage.getItem(THEME_STORAGE_KEY) === "light" ? "light" : "dark";
document.documentElement.dataset.theme = initialTheme;
updateCatalogThemeButton(initialTheme);

// Avoid flashing the catalog if the page loaded directly on ?lab=...
if (getLabFromLocation()) {
  catalogView.classList.add("hidden");
  workspaceView.classList.remove("hidden");
}

const list = document.getElementById("lab-list");
for (const lab of labs) {
  const link = document.createElement("a");
  link.href = `?lab=${lab.id}`;
  link.dataset.labId = lab.id;
  link.innerHTML = `<small>Activity ${lab.id.slice(3).padStart(2, "0")}</small><h2>${lab.title}</h2><p>${lab.description}</p><span aria-hidden="true">→</span>`;
  list.append(link);
}

function isPlainLeftClick(event) {
  return (
    event.button === 0 &&
    !event.metaKey &&
    !event.ctrlKey &&
    !event.shiftKey &&
    !event.altKey
  );
}

function loadMain() {
  if (mainModule) return Promise.resolve(mainModule);
  if (!mainPromise) {
    mainPromise = import("./main.js").then((mod) => {
      mod.initWorkspace({
        workspaceRoot: workspaceView,
        onNavigateCatalog() {
          if (location.search) {
            history.pushState({}, "", "./");
          }
          syncRoute();
        },
        onThemeChange: updateCatalogThemeButton,
        onStatusChange: updateCatalogVmStatus,
      });
      mod.applyTheme(document.documentElement.dataset.theme);
      mainModule = mod;
      return mod;
    });
  }
  return mainPromise;
}

async function syncRoute() {
  const selected = getLabFromLocation();
  if (selected) {
    catalogView.classList.add("hidden");
    workspaceView.classList.remove("hidden");
    const mod = await loadMain();
    // Re-check route in case the user navigated back while main.js was loading
    if (getLabFromLocation()?.id !== selected.id) return;
    await mod.enterLab(selected);
  } else {
    mainModule?.leaveLab();
    workspaceView.classList.add("hidden");
    catalogView.classList.remove("hidden");
    document.title = CATALOG_TITLE;
  }
}

list.addEventListener("click", (event) => {
  const link = event.target.closest("a[data-lab-id]");
  if (!link || !isPlainLeftClick(event)) return;
  event.preventDefault();
  const labId = link.dataset.labId;
  if (new URLSearchParams(location.search).get("lab") !== labId) {
    history.pushState({ lab: labId }, "", `?lab=${labId}`);
  }
  syncRoute();
});

themeButton?.addEventListener("click", () => {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  if (mainModule) {
    mainModule.applyTheme(next);
  } else {
    document.documentElement.dataset.theme = next;
    localStorage.setItem(THEME_STORAGE_KEY, next);
    updateCatalogThemeButton(next);
  }
});

window.addEventListener("popstate", () => {
  syncRoute();
});

if (getLabFromLocation()) {
  syncRoute();
} else {
  // Let the landing page paint before fetching main.js and warming up the VM in the background
  requestAnimationFrame(() => {
    loadMain()
      .then((mod) => {
        if (!getLabFromLocation()) mod.prebootInBackground();
      })
      .catch((err) => console.error("Background VM module load failed:", err));
  });
}
