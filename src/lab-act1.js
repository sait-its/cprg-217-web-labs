export const TEMPLATE_DIR = "/usr/share/cprg217/act1";
export const LAB_DIR = "/home/student/act1";

/**
 * Restore ~/act1 from the read-only pristine template baked into the EROFS image.
 */
export async function provisionLabFiles(vm) {
  const res = await vm.exec(
    "sh",
    ["-c", `mkdir -p "${LAB_DIR}" && rm -rf "${LAB_DIR}/evidence" && cp -a "${TEMPLATE_DIR}/." "${LAB_DIR}/"`],
    { user: "student" }
  );
  if (res.exitCode !== 0) {
    throw new Error(`Failed to reset lab files: ${res.stderr || res.stdout}`);
  }
}

const PY_GRADER = String.raw`
import argparse, hashlib, json, os, runpy, select, signal, sys, time, traceback
from pathlib import Path

cfg = json.loads(sys.stdin.read())
lab = Path(cfg["labDir"])
script = lab / "file_detective.py"
ev = lab / "evidence"
template_ev = Path(cfg["templateDir"]) / "evidence"

expected_hashes = {
    p.name: hashlib.md5(p.read_bytes()).hexdigest()
    for p in sorted(template_ev.iterdir())
    if p.is_file()
}
dup_hash = expected_hashes["helpdesk_notes.txt"]
dup_names = ["helpdesk_notes.txt", "notes_backup.txt"]
unique_names = [n for n in expected_hashes if n not in dup_names]


def run_cli(args, timeout=60.0):
    if not script.is_file():
        return 1, "", f"File not found: {script}"

    out_r, out_w = os.pipe()
    err_r, err_w = os.pipe()
    sys.stdout.flush()
    sys.stderr.flush()

    pid = os.fork()
    if pid == 0:
        code = 0
        try:
            os.close(out_r)
            os.close(err_r)
            os.dup2(out_w, 1)
            os.dup2(err_w, 2)
            os.close(out_w)
            os.close(err_w)
            devnull = os.open(os.devnull, os.O_RDONLY)
            os.dup2(devnull, 0)
            os.close(devnull)
            os.chdir(lab)
            sys.argv = [str(script), *args]
            sys.path[0] = str(lab)
            try:
                runpy.run_path(str(script), run_name="__main__")
            except SystemExit as exc:
                if exc.code is None:
                    code = 0
                elif isinstance(exc.code, int):
                    code = exc.code
                else:
                    sys.stderr.write(f"{exc.code}\n")
                    code = 1
            except BaseException:
                traceback.print_exc()
                code = 1
        finally:
            try:
                sys.stdout.flush()
                sys.stderr.flush()
            except Exception:
                pass
            os._exit(code)

    os.close(out_w)
    os.close(err_w)
    os.set_blocking(out_r, False)
    os.set_blocking(err_r, False)

    out_chunks = []
    err_chunks = []
    open_fds = {out_r: out_chunks, err_r: err_chunks}
    deadline = time.monotonic() + timeout
    timed_out = False
    status = None

    try:
        while open_fds or status is None:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                timed_out = True
                try:
                    os.kill(pid, signal.SIGKILL)
                except ProcessLookupError:
                    pass
                break
            if open_fds:
                ready, _, _ = select.select(list(open_fds.keys()), [], [], min(0.1, remaining))
                for fd in ready:
                    try:
                        chunk = os.read(fd, 65536)
                    except BlockingIOError:
                        continue
                    if chunk:
                        open_fds[fd].append(chunk)
                    else:
                        os.close(fd)
                        del open_fds[fd]
            elif status is None:
                time.sleep(min(0.02, remaining))
            if status is None:
                waited_pid, waited_status = os.waitpid(pid, os.WNOHANG)
                if waited_pid == pid:
                    status = waited_status
    finally:
        for fd in list(open_fds.keys()):
            os.close(fd)
        if status is None:
            _, status = os.waitpid(pid, 0)

    out = b"".join(out_chunks).decode("utf-8", errors="replace")
    err = b"".join(err_chunks).decode("utf-8", errors="replace")
    if timed_out:
        return None, out, err, True
    if os.WIFEXITED(status):
        rc = os.WEXITSTATUS(status)
    elif os.WIFSIGNALED(status):
        rc = -os.WTERMSIG(status)
    else:
        rc = 1
    return rc, out, err, False


results = []

# 1. Hash all five evidence files
rc, out, err, timed_out = run_cli(["evidence", "hash"])
missing = [
    f"{name} ({h[:8]}...)"
    for name, h in expected_hashes.items()
    if name not in out or h not in out
]
results.append({
    "id": "part1",
    "title": "Part 1: List all 5 evidence files & MD5 hashes",
    "passed": not timed_out and rc == 0 and len(missing) == 0,
    "detail": "The command did not finish within 60 seconds. It may be slow or waiting for input."
              if timed_out
              else ("All 5 filenames and official MD5 hashes found." if (rc == 0 and not missing)
                    else f"exit={rc}; missing: {', '.join(missing) or 'none'}\nstdout: {out.strip()}\nstderr: {err.strip()}"),
})

# 2a. Nonexistent folder validation
rc, out, err, timed_out = run_cli(["missing_folder", "hash"])
combined = (out + "\n" + err).strip()
has_tb = "Traceback (most recent call last):" in combined
expected = "Folder does not exist"
passed = not timed_out and rc != 0 and not has_tb and expected in combined
results.append({
    "id": "part2_missing",
    "title": "Part 2a: Clean error for nonexistent folder",
    "passed": passed,
    "detail": "The command did not finish within 60 seconds. It may be slow or waiting for input."
              if timed_out
              else (f"exit={rc}; found: {expected}" if passed
                    else f"Expected nonzero exit without traceback and the exact text '{expected}'. Got exit={rc}, traceback={has_tb}\n{combined}"),
})

# 2b. File instead of folder validation
rc, out, err, timed_out = run_cli(["evidence/settings.json", "hash"])
combined = (out + "\n" + err).strip()
has_tb = "Traceback (most recent call last):" in combined
expected = "Expected a folder, but received a file"
passed = not timed_out and rc != 0 and not has_tb and expected in combined
results.append({
    "id": "part2_file",
    "title": "Part 2b: Clean error when given a file path",
    "passed": passed,
    "detail": "The command did not finish within 60 seconds. It may be slow or waiting for input."
              if timed_out
              else (f"exit={rc}; found: {expected}" if passed
                    else f"Expected nonzero exit without traceback and the exact text '{expected}'. Got exit={rc}, traceback={has_tb}\n{combined}"),
})

# 3. Duplicate detection (--dedupe)
rc, out, err, timed_out = run_cli(["evidence", "hash", "--dedupe"])
has_dups = all(n in out for n in dup_names) and (dup_hash in out)
leaked_unique = [n for n in unique_names if n in out]
results.append({
    "id": "part3_dedupe",
    "title": "Part 3: --dedupe prints only duplicate pair & shared hash",
    "passed": not timed_out and rc == 0 and has_dups and len(leaked_unique) == 0,
    "detail": "The command did not finish within 60 seconds. It may be slow or waiting for input."
              if timed_out
              else (f"Correctly reported only {', '.join(dup_names)} ({dup_hash})."
                    if (rc == 0 and has_dups and not leaked_unique)
                    else f"exit={rc}; has_dups={has_dups}; unexpected unique files={leaked_unique}\nstdout: {out.strip()}\nstderr: {err.strip()}"),
})

# 4. Evidence integrity check
actual_files = sorted(p.name for p in ev.iterdir()) if ev.exists() else []
expected_files = sorted(expected_hashes.keys())
modified = []
if actual_files == expected_files:
    for name, h in expected_hashes.items():
        actual_h = hashlib.md5((ev / name).read_bytes()).hexdigest()
        if actual_h != h:
            modified.append(name)
intact = (actual_files == expected_files) and len(modified) == 0
results.append({
    "id": "integrity",
    "title": "Read-only rule: evidence/ folder completely unchanged",
    "passed": intact,
    "detail": "All 5 official evidence files match their original bytes."
              if intact
              else f"Files={actual_files}, modified={modified}",
})

print(json.dumps({"results": results, "expectedHashes": expected_hashes}))
`;

/**
 * Run all 5 CPRG217 Activity 1 submission checks in a single Python process
 * (using copy-on-write os.fork() per test case to avoid 4 extra Python cold starts).
 */
export async function runLabChecks(vm, { onProgress = () => {} } = {}) {
  onProgress({ current: 1, total: 5, id: "part1", label: "running all Activity 1 checks" });
  const payload = JSON.stringify({
    labDir: LAB_DIR,
    templateDir: TEMPLATE_DIR,
  });

  const res = await vm.exec("python3", ["-c", PY_GRADER], {
    cwd: LAB_DIR,
    input: payload,
    user: "student",
  });

  if (res.exitCode !== 0) {
    throw new Error(`Grader failed: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout);
}
