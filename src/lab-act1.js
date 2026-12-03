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

/**
 * Run all 5 CPRG217 Activity 1 submission checks inside the VM via vm.exec().
 */
export async function runLabChecks(vm, { onProgress = () => {} } = {}) {
  const checks = [
    ["part1", "hash evidence files", ["evidence", "hash"]],
    ["part2_missing", "check a missing folder", ["missing_folder", "hash"]],
    ["part2_file", "check a file path", ["evidence/settings.json", "hash"]],
    ["part3_dedupe", "find duplicates", ["evidence", "hash", "--dedupe"]],
  ];
  const commandResults = [];
  for (const [index, [id, label, args]] of checks.entries()) {
    onProgress({ current: index + 1, total: 5, id, label });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 60_000);
    try {
      const result = await vm.exec("python", [`${LAB_DIR}/file_detective.py`, ...args], {
        cwd: LAB_DIR,
        user: "student",
        signal: controller.signal,
      });
      commandResults.push({ id, rc: result.exitCode, out: result.stdout, err: result.stderr });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      commandResults.push({ id, rc: null, out: "", err: "", timedOut: true });
    } finally {
      clearTimeout(timer);
    }
  }

  const expectedJson = JSON.stringify({
    labDir: LAB_DIR,
    templateDir: TEMPLATE_DIR,
    commandResults,
  });

  const pyGrader = `
import hashlib, json, sys
from pathlib import Path

cfg = json.loads(sys.stdin.read())
lab = Path(cfg["labDir"])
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

results = []

command_results = iter(cfg["commandResults"])

def run_cli(args):
    result = next(command_results)
    return result["rc"], result["out"], result["err"]

# 1. Hash all five evidence files
rc, out, err = run_cli(["evidence", "hash"])
missing = [
    f"{name} ({h[:8]}...)"
    for name, h in expected_hashes.items()
    if name not in out or h not in out
]
results.append({
    "id": "part1",
    "title": "Part 1: List all 5 evidence files & MD5 hashes",
    "passed": rc == 0 and len(missing) == 0,
    "detail": "All 5 filenames and official MD5 hashes found." if (rc == 0 and not missing)
              else f"exit={rc}; missing: {', '.join(missing) or 'none'}\\nstdout: {out.strip()}\\nstderr: {err.strip()}",
})

# 2a. Nonexistent folder validation
rc, out, err = run_cli(["missing_folder", "hash"])
combined = (out + "\\n" + err).strip()
has_tb = "Traceback (most recent call last):" in combined
expected = "Folder does not exist"
passed = rc != 0 and not has_tb and expected in combined
results.append({
    "id": "part2_missing",
    "title": "Part 2a: Clean error for nonexistent folder",
    "passed": passed,
    "detail": f"exit={rc}; found: {expected}" if passed
              else f"Expected nonzero exit without traceback and the exact text '{expected}'. Got exit={rc}, traceback={has_tb}\\n{combined}",
})

# 2b. File instead of folder validation
rc, out, err = run_cli(["evidence/settings.json", "hash"])
combined = (out + "\\n" + err).strip()
has_tb = "Traceback (most recent call last):" in combined
expected = "Expected a folder, but received a file"
passed = rc != 0 and not has_tb and expected in combined
results.append({
    "id": "part2_file",
    "title": "Part 2b: Clean error when given a file path",
    "passed": passed,
    "detail": f"exit={rc}; found: {expected}" if passed
              else f"Expected nonzero exit without traceback and the exact text '{expected}'. Got exit={rc}, traceback={has_tb}\\n{combined}",
})

# 3. Duplicate detection (--dedupe)
rc, out, err = run_cli(["evidence", "hash", "--dedupe"])
has_dups = all(n in out for n in dup_names) and (dup_hash in out)
leaked_unique = [n for n in unique_names if n in out]
results.append({
    "id": "part3_dedupe",
    "title": "Part 3: --dedupe prints only duplicate pair & shared hash",
    "passed": rc == 0 and has_dups and len(leaked_unique) == 0,
    "detail": f"Correctly reported only {', '.join(dup_names)} ({dup_hash})."
              if (rc == 0 and has_dups and not leaked_unique)
              else f"exit={rc}; has_dups={has_dups}; unexpected unique files={leaked_unique}\\nstdout: {out.strip()}\\nstderr: {err.strip()}",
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

# A timeout is a failed check, including for checks expecting a nonzero exit.
for result, command in zip(results, cfg["commandResults"]):
    if command.get("timedOut"):
        result["passed"] = False
        result["detail"] = "The command did not finish within 60 seconds. It may be slow or waiting for input."

print(json.dumps({"results": results, "expectedHashes": expected_hashes}))
`;

  onProgress({ current: 5, total: 5, id: "integrity", label: "verify evidence files" });
  const res = await vm.exec("python3", ["-c", pyGrader], {
    input: expectedJson,
    user: "student",
  });

  if (res.exitCode !== 0) {
    throw new Error(`Grader failed: ${res.stderr || res.stdout}`);
  }
  return JSON.parse(res.stdout);
}
