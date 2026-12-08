import "./style.css";

// The container supplies this text at startup; static/dev deployments may omit it.
fetch("/server-name.txt", { cache: "no-store" })
  .then(response => response.ok && response.headers.get("content-type")?.startsWith("text/plain") ? response.text() : "")
  .then(name => {
    const element = document.getElementById("server-name");
    if (element && name.trim()) {
      element.textContent = `Served by: ${name.trim()}`;
      element.hidden = false;
    }
  })
  .catch(() => {});

const labs = [
  { id: "act1", title: "Python File Processing", description: "Inspect files and identify duplicate evidence using Python and MD5 hashes.", file: "file_detective.py", hasCheck: true, hasReset: true },
  { id: "act2", title: "Project Workspace Builder", description: "Write and test a Bash script that creates project folders and protects existing work.", file: "create-workspace.sh", hasCheck: true, hasReset: false },
  { id: "act3", title: "Linux System Information Collector", description: "Use shell scripts to inspect CPU, memory, disk usage and local accounts.", file: "linux-sys-info.sh", hasCheck: true, hasReset: false },
  { id: "act7", title: "Scheduled System Reporting", description: "Schedule a Bash report with cron and diagnose failures using its logs.", file: "daily-report.sh", hasCheck: true, hasReset: true },
  { id: "act8", title: "Broken Automation Rescue", description: "Repair a Python reporting script and verify five fixes with the supplied checker.", file: "report_runner.py", hasCheck: true, hasReset: true },
];

const selected = labs.find(lab => lab.id === new URLSearchParams(location.search).get("lab"));
document.documentElement.dataset.theme = localStorage.getItem("unkernel-lab-theme") === "light" ? "light" : "dark";

if (selected) {
  const guides = import.meta.glob("./act*.html", { query: "?raw", import: "default" });
  const [shell, guide] = await Promise.all([
    import("./workspace.html?raw"),
    guides[`./${selected.id}.html`](),
  ]);
  document.body.innerHTML = shell.default;
  document.querySelector(".guide-content").innerHTML = guide;
  document.title = `CPRG217 · Activity ${selected.id.slice(3)}: ${selected.title}`;
  document.querySelector(".brand h1").textContent = document.title;
  const tabs = document.querySelector(".tab-list");
  for (const panel of document.querySelectorAll(".tab-panel")) {
    const id = panel.id.slice(6);
    const button = document.createElement("button");
    button.className = panel.classList.contains("active") ? "tab active" : "tab";
    button.dataset.tab = id;
    button.textContent = id === "overview" ? "Overview" : id === "submit" ?
      (selected.hasCheck ? "Check & Submit" : "Submission") : "Part " + id.slice(4);
    tabs.append(button);
  }
  const toolbar = document.querySelector(".terminal-quick");
  const folder = selected.folder ?? selected.id;
  const dir = "~/" + folder;
  const commands = [[`cd ${dir}`, `cd ${dir} && clear`]];
  if (selected.file) {
    for (const editor of ["nano", "vim"]) commands.push([editor, `${editor} ${dir}/${selected.file}`]);
  }
  for (const [label, cmd] of commands) {
    const button = document.createElement("button");
    button.className = "mini-btn cmd-chip";
    button.dataset.cmd = cmd;
    button.textContent = label;
    toolbar.insertBefore(button, toolbar.querySelector(".toolbar-sep"));
  }
  if (!selected.hasCheck) {
    document.getElementById("btn-check").remove();
  }
  if (!selected.hasReset) {
    document.getElementById("btn-reset-lab").remove();
  }
  document.body.dataset.lab = selected.id;
  document.body.dataset.folder = folder;
  if (selected.file) document.body.dataset.file = selected.file;
  await import("./main.js");
} else {
  const themeButton = document.getElementById("catalog-theme");
  const updateThemeButton = () => {
    const isLight = document.documentElement.dataset.theme === "light";
    document.getElementById("catalog-sun").classList.toggle("hidden", isLight);
    document.getElementById("catalog-moon").classList.toggle("hidden", !isLight);
    themeButton.title = isLight ? "Switch to dark mode" : "Switch to light mode";
    themeButton.setAttribute("aria-label", isLight ? "Switch to dark mode" : "Switch to light mode");
  };
  updateThemeButton();
  themeButton.addEventListener("click", () => {
    const nextTheme = document.documentElement.dataset.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = nextTheme;
    localStorage.setItem("unkernel-lab-theme", nextTheme);
    updateThemeButton();
  });

  const list = document.getElementById("lab-list");
  for (const lab of labs) {
    const link = document.createElement("a");
    link.href = `?lab=${lab.id}`;
    link.innerHTML = `<small>Activity ${lab.id.slice(3).padStart(2, "0")}</small><h2>${lab.title}</h2><p>${lab.description}</p><span aria-hidden="true">→</span>`;
    list.append(link);
  }
}
