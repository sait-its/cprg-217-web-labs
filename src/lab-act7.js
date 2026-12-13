import { runStreamingGrader } from "./check-stream.js";

export const TEMPLATE_DIR = "/usr/share/cprg217/act7";
export const LAB_DIR = "/home/student/act7";

export async function resetActivity7(vm) {
  const cmd = [
    `mkdir -p "${LAB_DIR}"`,
    `rm -rf "${LAB_DIR}/data" "${LAB_DIR}/reports" "${LAB_DIR}/logs" "${LAB_DIR}/daily-report.sh"`,
    `cp -a "${TEMPLATE_DIR}/." "${LAB_DIR}/"`,
    `mkdir -p "${LAB_DIR}/reports" "${LAB_DIR}/logs"`,
    `chmod 755 "${LAB_DIR}/daily-report.sh"`,
    `crontab -r 2>/dev/null || true`,
  ].join(" && ");
  const result = await vm.exec("sh", ["-c", cmd], { user: "student" });
  if (result.exitCode !== 0) {
    throw new Error(`Failed to reset Activity 7 files: ${result.stderr || result.stdout}`);
  }
}

const grader = String.raw`
import json, os, re, shutil, subprocess, sys, tempfile
from pathlib import Path

lab = Path("/home/student/act7")
template = Path("/usr/share/cprg217/act7")
script = lab / "daily-report.sh"
data_file = lab / "data" / "servers.txt"
reports_dir = lab / "reports"
log_file = lab / "logs" / "cron.log"

CRON_ENV = {
    "HOME": str(Path.home()),
    "PATH": "/usr/bin:/bin",
    "SHELL": "/bin/sh",
}

TIMESTAMP_RE = re.compile(
    r"(\d{4}[-/]\d{2}[-/]\d{2}|\d{8}[-_]\d{6}|\b\d{2}:\d{2}(:\d{2})?\b)"
)
REPORT_TS_RE = re.compile(r"(\d{8})[-_]?(\d{4})(\d{2})")
SUCCESS_LOG_RE = re.compile(r"saved\s+successfully", re.IGNORECASE)
ERROR_LOG_RE = re.compile(
    r"(no such file|not found|does not exist|not readable|unreadable|error|missing|cannot|could not|unable to|failed|permission denied)",
    re.IGNORECASE,
)

def run_cron(cwd):
    return subprocess.run(
        ["/bin/bash", str(script)],
        cwd=str(cwd),
        env=CRON_ENV,
        stdin=subprocess.DEVNULL,
        capture_output=True,
        text=True,
        timeout=30,
    )

def validate_script_basics():
    if not script.is_file():
        return "The file ~/act7/daily-report.sh does not exist."
    if not os.access(script, os.X_OK):
        return "Make ~/act7/daily-report.sh executable with chmod +x ~/act7/daily-report.sh."
    source = script.read_text(encoding="utf-8", errors="replace")
    lines = source.splitlines()
    if not lines or not (lines[0].startswith("#!/usr/bin/env bash") or lines[0].startswith("#!/bin/bash")):
        return "Start ~/act7/daily-report.sh with #!/usr/bin/env bash (or #!/bin/bash)."
    syntax = subprocess.run(["bash", "-n", str(script)], capture_output=True, text=True, timeout=15)
    if syntax.returncode != 0:
        return "Bash syntax error: " + syntax.stderr.strip()
    code_only = "\n".join(line.split("#", 1)[0] for line in lines[1:])
    if re.search(r"(^|[;&|\s])read(\s|$)", code_only):
        return "Remove interactive 'read' prompts so the script can run unattended under cron."
    return None

def check_1():
    err = validate_script_basics()
    if err:
        return False, err

    source = script.read_text(encoding="utf-8", errors="replace")
    has_dynamic_base = "BASH_SOURCE" in source
    expected_servers = [
        line.strip()
        for line in (template / "data" / "servers.txt").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]

    reports_dir.mkdir(parents=True, exist_ok=True)
    before = set(reports_dir.iterdir())
    created_files = []
    try:
        with tempfile.TemporaryDirectory(prefix="act7-cwd-", dir="/tmp") as tmpdir:
            tmp = Path(tmpdir)
            res = run_cron(tmp)
            if res.returncode != 0:
                return False, f"Script failed when run from /tmp with a minimal cron environment (exit={res.returncode}): {(res.stderr or res.stdout).strip()}"
            stray = list(tmp.iterdir())
            if stray:
                return False, f"Script created files inside its working directory ({[p.name for p in stray]}). Use absolute paths rooted at BASE_DIR."

            after = set(reports_dir.iterdir())
            new_files = sorted(p for p in (after - before) if p.is_file())
            created_files.extend(new_files)
            if not new_files:
                return False, "Script exited 0 from /tmp but did not create a new report file in ~/act7/reports/."

            report_text = new_files[-1].read_text(encoding="utf-8", errors="replace")
            missing_servers = [s for s in expected_servers if s not in report_text]
            if missing_servers:
                return False, f"Generated report {new_files[-1].name} is missing tracked servers: {', '.join(missing_servers)}."
            if not TIMESTAMP_RE.search(res.stdout):
                return False, f"Print a timestamped success message to stdout after creating the report. Got stdout: {res.stdout.strip()!r}"
            if "saved successfully" not in res.stdout.lower():
                return False, f"Include the exact words 'saved successfully' in the stdout success message. Got stdout: {res.stdout.strip()!r}"

        backup_reports = lab / ".reports.__check_bak"
        if backup_reports.exists():
            shutil.rmtree(backup_reports)
        shutil.move(str(reports_dir), str(backup_reports))
        try:
            with tempfile.TemporaryDirectory(prefix="act7-mkdir-", dir="/tmp") as tmpdir:
                res2 = run_cron(tmpdir)
                recreated = reports_dir.is_dir() and any(p.is_file() for p in reports_dir.iterdir())
        finally:
            if reports_dir.exists():
                shutil.rmtree(reports_dir)
            shutil.move(str(backup_reports), str(reports_dir))

        if res2.returncode != 0 or not recreated:
            return False, "Ensure the script creates a missing reports/ directory with mkdir -p \"$REPORT_DIR\"."

        bonus = " (Bonus: dynamic BASE_DIR via BASH_SOURCE detected!)" if has_dynamic_base else ""
        return True, f"Succeeded from /tmp under a minimal cron environment, recreated missing reports/, and wrote a valid timestamped report.{bonus}"
    finally:
        for p in created_files:
            if p.exists():
                p.unlink()

def check_2():
    err = validate_script_basics()
    if err:
        return False, err
    if not data_file.is_file():
        return False, "Restore ~/act7/data/servers.txt before running checks."

    reports_dir.mkdir(parents=True, exist_ok=True)
    before = set(reports_dir.iterdir())
    backup_data = lab / "data" / ".servers.txt.__check_bak"
    if backup_data.exists():
        backup_data.unlink()
    shutil.move(str(data_file), str(backup_data))
    try:
        with tempfile.TemporaryDirectory(prefix="act7-err-", dir="/tmp") as tmpdir:
            res = run_cron(tmpdir)
    finally:
        shutil.move(str(backup_data), str(data_file))

    after = set(reports_dir.iterdir())
    stray_reports = [p for p in (after - before) if p.is_file()]
    for p in stray_reports:
        p.unlink()

    if res.returncode == 0:
        return False, "When data/servers.txt is missing, the script must exit with a nonzero status (exit 1)."
    if not res.stderr.strip():
        return False, "Write the error message to standard error (>&2), not stdout."
    if not TIMESTAMP_RE.search(res.stderr):
        return False, f"Include a timestamp in the stderr error message. Got stderr: {res.stderr.strip()!r}"
    if "data file not found or unreadable" not in res.stderr.lower():
        return False, f"Include the exact words 'data file not found or unreadable' in the stderr error message. Got stderr: {res.stderr.strip()!r}"
    if stray_reports:
        return False, "Do not create a report file when data/servers.txt is missing."

    if not log_file.is_file() or not log_file.read_text(encoding="utf-8", errors="replace").strip():
        return False, "No log entries found in ~/act7/logs/cron.log. Run your redirected command (>> \".../logs/cron.log\" 2>&1) for both success and error cases."

    stderr_sig = re.sub(r"[0-9:/-]+", " ", res.stderr).strip().lower()
    stderr_sig = re.sub(r"\s+", " ", stderr_sig)

    def is_error_line(line):
        if ERROR_LOG_RE.search(line):
            return True
        if len(stderr_sig) >= 8:
            norm = re.sub(r"[0-9:/-]+", " ", line).strip().lower()
            norm = re.sub(r"\s+", " ", norm)
            if stderr_sig in norm:
                return True
        return False

    log_lines = log_file.read_text(encoding="utf-8", errors="replace").splitlines()
    has_success = any(SUCCESS_LOG_RE.search(line) and not is_error_line(line) for line in log_lines)
    has_error = any(is_error_line(line) for line in log_lines)
    if not (has_success and has_error):
        return False, f"~/act7/logs/cron.log must show both a normal success entry (found={has_success}) and a captured error entry (found={has_error})."

    return True, f"Failed cleanly to stderr (exit={res.returncode}) when servers.txt was missing, and ~/act7/logs/cron.log captures both success and error entries."

def check_3():
    if not reports_dir.is_dir():
        return False, "~/act7/reports/ directory does not exist."
    report_files = sorted(p for p in reports_dir.iterdir() if p.is_file())
    if len(report_files) < 2:
        return False, f"Found {len(report_files)} report file(s) in ~/act7/reports/. Let cron generate at least 2 timestamped reports in different minutes."

    all_minutes = set()
    cron_minutes = set()
    cron_report_names = set()
    for p in report_files:
        m = REPORT_TS_RE.search(p.name)
        if m:
            minute_key = f"{m.group(1)}-{m.group(2)}"
            sec = int(m.group(3))
        else:
            mtime = int(p.stat().st_mtime)
            minute_key = str(mtime // 60)
            sec = mtime % 60
        all_minutes.add(minute_key)
        if 0 <= sec <= 5:
            cron_minutes.add(minute_key)
            cron_report_names.add(p.name)

    if len(all_minutes) < 2:
        return False, "Found multiple reports, but all are from the same minute. Wait at least 2–3 minutes so cron generates reports across at least 2 different minutes."

    if len(cron_minutes) < 2:
        return False, (
            f"Found {len(report_files)} report(s) in ~/act7/reports/, but only {len(cron_minutes)} distinct minute(s) "
            "ran at the top of the minute (:00–:05). Manual Part 3 runs do not count — schedule the job with crontab -e "
            "and let cron generate at least 2 reports in different minutes."
        )

    if not log_file.is_file():
        return False, "~/act7/logs/cron.log does not exist."
    log_lines = log_file.read_text(encoding="utf-8", errors="replace").splitlines()
    cron_log_minutes = set()
    for line in log_lines:
        if not (SUCCESS_LOG_RE.search(line) and not ERROR_LOG_RE.search(line)):
            continue
        matched_report = any(name in line for name in cron_report_names)
        m_ts = REPORT_TS_RE.search(line)
        m_hms = re.search(r"\b(\d{2}):(\d{2}):(\d{2})\b", line)
        if matched_report:
            if m_ts:
                cron_log_minutes.add(f"{m_ts.group(1)}-{m_ts.group(2)}")
            else:
                cron_log_minutes.add(line)
        elif m_ts and 0 <= int(m_ts.group(3)) <= 5:
            cron_log_minutes.add(f"{m_ts.group(1)}-{m_ts.group(2)}")
        elif m_hms and 0 <= int(m_hms.group(3)) <= 5:
            cron_log_minutes.add(f"{m_hms.group(1)}:{m_hms.group(2)}")

    if len(cron_log_minutes) < 2:
        return False, (
            f"Found scheduled reports across {len(cron_minutes)} minutes, but only {len(cron_log_minutes)} matching "
            "top-of-minute (:00–:05) success entry(s) in ~/act7/logs/cron.log. Ensure cron redirects output with "
            '>> "/home/student/act7/logs/cron.log" 2>&1.'
        )

    return True, f"Found scheduled top-of-minute (:00–:05) reports across {len(cron_minutes)} distinct minutes with matching entries in ~/act7/logs/cron.log."

def check_4():
    if not log_file.is_file():
        return False, "~/act7/logs/cron.log does not exist."
    log_lines = log_file.read_text(encoding="utf-8", errors="replace").splitlines()
    err_idx = next(
        (i for i, line in enumerate(log_lines) if re.search(r"no such file or directory", line, re.IGNORECASE)),
        None,
    )
    if err_idx is None:
        return False, "No missing-script error ('No such file or directory') found in ~/act7/logs/cron.log. Complete Part 5 by simulating a broken script filename in crontab."

    rec_idx = next(
        (i for i in range(err_idx + 1, len(log_lines))
         if SUCCESS_LOG_RE.search(log_lines[i]) and not ERROR_LOG_RE.search(log_lines[i])),
        None,
    )
    if rec_idx is None:
        return False, f"Found the missing-script error on line {err_idx + 1} of cron.log, but no subsequent recovered success entry after it. Fix the typo in crontab and wait for a new scheduled run."

    return True, f"Verified failure on line {err_idx + 1} followed by recovered success on line {rec_idx + 1} in ~/act7/logs/cron.log."

def check_5():
    ct = subprocess.run(["crontab", "-l"], capture_output=True, text=True, timeout=15)
    if ct.returncode != 0:
        if "no crontab" in (ct.stderr + ct.stdout).lower():
            return False, "No crontab found for student. Use crontab -e to add the every-minute entry and the commented 8:00 a.m. daily entry."
        return False, f"Could not inspect crontab: {(ct.stderr or ct.stdout).strip()}"

    ct_lines = [line.strip() for line in ct.stdout.splitlines() if line.strip()]

    every_min = next(
        (line for line in ct_lines
         if re.match(r"^(#\s*)?\*\s+\*\s+\*\s+\*\s+\*\s+.*daily-report\.sh", line)),
        None,
    )
    if not every_min:
        return False, "Crontab is missing the every-minute entry for daily-report.sh (* * * * * /bin/bash \"/home/student/act7/daily-report.sh\" >> \"/home/student/act7/logs/cron.log\" 2>&1)."

    swapped = any(re.match(r"^(#\s*)?0?8\s+0+\s+\*\s+\*\s+\*\s+", line) for line in ct_lines)
    if swapped:
        return False, "Cron fields are 'minute hour ...' — '8 0 * * *' runs at 12:08 a.m.; use '0 8 * * *' for 8:00 a.m."

    daily_match = next(
        (line for line in ct_lines
         if re.match(r"^(#\s*)?0+\s+0?8\s+\*\s+\*\s+\*\s+.*daily-report\.sh", line)),
        None,
    )
    if not daily_match:
        return False, "Add the 8:00 a.m. daily cron entry in crontab -e (e.g. # 0 8 * * * /bin/bash \"/home/student/act7/daily-report.sh\" >> \"/home/student/act7/logs/cron.log\" 2>&1)."

    return True, f"Crontab contains both the every-minute entry and the 8:00 a.m. daily schedule: {daily_match}"

checks = [
    ("Directory-independent execution", check_1),
    ("Error handling & stdout/stderr redirection", check_2),
    ("Proof of scheduled cron runs", check_3),
    ("Planted failure diagnosis & recovery", check_4),
    ("Crontab & 8:00 a.m. daily schedule", check_5),
]

for title, fn in checks:
    try:
        passed, detail = fn()
    except Exception as exc:
        passed, detail = False, str(exc)
    print(json.dumps({"result": {"title": title, "passed": bool(passed), "detail": detail}}), flush=True)

`;

export async function runActivity7Checks(vm, { onProgress = () => {}, onResult = () => {} } = {}) {
  onProgress({ current: 1, total: 5, label: "Evaluating Activity 7 script, logs, and crontab" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 90_000);
  const completed = [];
  try {
    return await runStreamingGrader(vm, grader, {
      cwd: LAB_DIR,
      signal: controller.signal,
      onResult(item) {
        completed.push(item);
        onResult(item);
      },
    });
  } catch (error) {
    if (!controller.signal.aborted) throw error;
    const titles = [
      "Directory-independent execution",
      "Error handling & stdout/stderr redirection",
      "Proof of scheduled cron runs",
      "Planted failure diagnosis & recovery",
      "Crontab & 8:00 a.m. daily schedule",
    ];
    const timedOut = titles.slice(completed.length).map((title) => ({
      title, passed: false, detail: "Checks timed out after 90 seconds.",
    }));
    return { results: completed.concat(timedOut) };
  } finally {
    clearTimeout(timer);
  }
}
