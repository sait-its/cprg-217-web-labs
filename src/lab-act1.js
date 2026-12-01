export const LAB_DIR = "/home/student/act1";

// Official bytes from act1_files.zip (base64-encoded to guarantee exact MD5 hashes)
export const STARTER_SCRIPT_B64 =
  "aW1wb3J0IGFyZ3BhcnNlCmltcG9ydCBoYXNobGliCmZyb20gcGF0aGxpYiBpbXBvcnQgUGF0aAoKcGFyc2VyID0gYXJncGFyc2UuQXJndW1lbnRQYXJzZXIoZGVzY3JpcHRpb249Ikluc3BlY3QgZmlsZXMgaW4gYSBmb2xkZXIuIikKcGFyc2VyLmFkZF9hcmd1bWVudCgiZm9sZGVyIiwgdHlwZT1QYXRoKQpwYXJzZXIuYWRkX2FyZ3VtZW50KCJhY3Rpb24iLCBjaG9pY2VzPVsiaGFzaCJdKQphcmdzID0gcGFyc2VyLnBhcnNlX2FyZ3MoKQoKZm9yIGZpbGVfcGF0aCBpbiBzb3J0ZWQoYXJncy5mb2xkZXIuaXRlcmRpcigpKToKICAgIGlmIGZpbGVfcGF0aC5pc19maWxlKCk6CiAgICAgICAgZGlnZXN0ID0gaGFzaGxpYi5tZDUoZmlsZV9wYXRoLnJlYWRfYnl0ZXMoKSkuaGV4ZGlnZXN0KCkKICAgICAgICBwcmludChmIntmaWxlX3BhdGgubmFtZX0ge2RpZ2VzdH0iKQo=";

export const EVIDENCE_FILES_B64 = {
  "helpdesk_notes.txt":
    "SGVscGRlc2sgU2hpZnQgTm90ZXMgLSAyMDI3LTAxLTA0Ci0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLQowODozMCAtIENoZWNrZWQgb3Zlcm5pZ2h0IHRpY2tldCBxdWV1ZS4gNCBwYXNzd29yZCByZXNldCByZXF1ZXN0cyBjb21wbGV0ZWQuCjA5OjE1IC0gUm9vbSBOTi0zMDQgcHJpbnRlciBvZmZsaW5lOyBjbGVhcmVkIHBhcGVyIGphbSBhbmQgcmVzdGFydGVkIHByaW50IHNwb29sZXIuCjEwOjQwIC0gQWNjb3VudGluZyB1c2VyIHJlcG9ydGVkIHNsb3cgc2hhcmVkIGRyaXZlIGFjY2VzczsgZXNjYWxhdGVkIHRvIHNlcnZlciB0ZWFtLgoxMToyMCAtIFJlcGxhY2VkIGZhdWx0eSBEaXNwbGF5UG9ydCBjYWJsZSBvbiB3b3Jrc3RhdGlvbiBXUy0xMDQuCjEzOjA1IC0gVmVyaWZpZWQgYW50aXZpcnVzIGRlZmluaXRpb25zIHVwZGF0ZWQgYWNyb3NzIGFsbCBsYWIgbWFjaGluZXMuCjE1OjQ1IC0gSGFuZG92ZXIgY29tcGxldGUuIE5vIGNyaXRpY2FsIGluY2lkZW50cyBwZW5kaW5nLgo=",
  "network_notes.txt":
    "TmV0d29yayBNYWludGVuYW5jZSBMb2cgLSAyMDI3LTAxLTA0Ci0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLQpDb3JlIFN3aXRjaDogU1ctQ09SRS0wMSAoRmlybXdhcmUgMTYuMTIuNCkKVkxBTiAxMCAoU3RhZmYpOiAxMC4yMC4xMC4wLzI0IC0gTm9ybWFsIHRyYWZmaWMsIDEyJSBhdmVyYWdlIHV0aWxpemF0aW9uLgpWTEFOIDIwIChMYWJzKTogIDEwLjIwLjIwLjAvMjQgLSBESENQIGxlYXNlIHBvb2wgYXQgNjQlIGNhcGFjaXR5LgpWTEFOIDMwIChHdWVzdCk6IDEwLjIwLjMwLjAvMjQgLSBCYW5kd2lkdGggY2FwIHZlcmlmaWVkIGF0IDI1IE1icHMgcGVyIGNsaWVudC4KCk5vdGVzOgotIFJlcGxhY2VkIFBhdGNoIENhYmxlICMxNCBvbiBSYWNrIEIgZHVlIHRvIGludGVybWl0dGVudCBsaW5rIGRyb3BzLgotIEROUyBmb3J3YXJkZXJzIHRlc3RlZCBhbmQgcmVzcG9uZGluZyB1bmRlciAxNSBtcy4KLSBTY2hlZHVsZWQgZmlyZXdhbGwgY29uZmlnIGJhY2t1cCBmb3IgRnJpZGF5IGF0IDIyOjAwLgo=",
  "notes_backup.txt":
    "SGVscGRlc2sgU2hpZnQgTm90ZXMgLSAyMDI3LTAxLTA0Ci0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLQowODozMCAtIENoZWNrZWQgb3Zlcm5pZ2h0IHRpY2tldCBxdWV1ZS4gNCBwYXNzd29yZCByZXNldCByZXF1ZXN0cyBjb21wbGV0ZWQuCjA5OjE1IC0gUm9vbSBOTi0zMDQgcHJpbnRlciBvZmZsaW5lOyBjbGVhcmVkIHBhcGVyIGphbSBhbmQgcmVzdGFydGVkIHByaW50IHNwb29sZXIuCjEwOjQwIC0gQWNjb3VudGluZyB1c2VyIHJlcG9ydGVkIHNsb3cgc2hhcmVkIGRyaXZlIGFjY2VzczsgZXNjYWxhdGVkIHRvIHNlcnZlciB0ZWFtLgoxMToyMCAtIFJlcGxhY2VkIGZhdWx0eSBEaXNwbGF5UG9ydCBjYWJsZSBvbiB3b3Jrc3RhdGlvbiBXUy0xMDQuCjEzOjA1IC0gVmVyaWZpZWQgYW50aXZpcnVzIGRlZmluaXRpb25zIHVwZGF0ZWQgYWNyb3NzIGFsbCBsYWIgbWFjaGluZXMuCjE1OjQ1IC0gSGFuZG92ZXIgY29tcGxldGUuIE5vIGNyaXRpY2FsIGluY2lkZW50cyBwZW5kaW5nLgo=",
  "settings.json":
    "ewogICJlbnZpcm9ubWVudCI6ICJzdGFnaW5nIiwKICAic2l0ZV9jb2RlIjogIkNQUkctTEFCLTAxIiwKICAibG9nZ2luZyI6IHsKICAgICJsZXZlbCI6ICJJTkZPIiwKICAgICJyZXRlbnRpb25fZGF5cyI6IDMwLAogICAgInBhdGgiOiAiL3Zhci9sb2cvZmlsZV9kZXRlY3RpdmUubG9nIgogIH0sCiAgIm1vbml0b3JpbmciOiB7CiAgICAiZW5hYmxlZCI6IHRydWUsCiAgICAicG9sbF9pbnRlcnZhbF9zZWNvbmRzIjogNjAsCiAgICAiYWxlcnRfZW1haWwiOiAib3BzLWFsZXJ0c0BleGFtcGxlLmludGVybmFsIgogIH0sCiAgInJlYWRfb25seV9tb2RlIjogdHJ1ZQp9Cg==",
  "workstation_list.csv":
    "aG9zdG5hbWUsZGVwYXJ0bWVudCxvcyxpcF9hZGRyZXNzLHN0YXR1cwpXUy0xMDEsQWNjb3VudGluZyxXaW5kb3dzIDExIEVudGVycHJpc2UsMTAuMjAuMTAuMjEsQWN0aXZlCldTLTEwMixBY2NvdW50aW5nLFdpbmRvd3MgMTEgRW50ZXJwcmlzZSwxMC4yMC4xMC4yMixBY3RpdmUKV1MtMTAzLElUIFN1cHBvcnQsV2luZG93cyAxMSBFbnRlcnByaXNlLDEwLjIwLjEwLjM1LEFjdGl2ZQpXUy0xMDQsT3BlcmF0aW9ucyxXaW5kb3dzIDExIFBybywxMC4yMC4xMC40NCxNYWludGVuYW5jZQpXUy0xMDUsSFIsV2luZG93cyAxMSBFbnRlcnByaXNlLDEwLjIwLjEwLjUxLEFjdGl2ZQpXUy0xMDYsSVQgU3VwcG9ydCxVYnVudHUgMjYuMDQgTFRTLDEwLjIwLjEwLjYwLEFjdGl2ZQo=",
};

export const EXPECTED_HASHES = {
  "helpdesk_notes.txt": "de7c6c2a2ff9a2a460cdd33a92f09512",
  "network_notes.txt": "56e68b5ef31940a1b001548c517755ad",
  "notes_backup.txt": "de7c6c2a2ff9a2a460cdd33a92f09512",
  "settings.json": "b0fc4f9d0d30b0bae212c764192c2774",
  "workstation_list.csv": "d20a763f87998c18a4106cf02d5afee7",
};

/**
 * Provision `python` symlink and official ~/act1 starter files inside the VM.
 * When `force` is false, existing file_detective.py is preserved so student edits survive reloads.
 */
export async function provisionLabFiles(vm, { force = false } = {}) {
  await vm.exec("sh", ["-c", "ln -sf /usr/local/bin/python3 /usr/local/bin/python"], {
    user: "root",
  });

  const payload = JSON.stringify({
    labDir: LAB_DIR,
    starterScriptB64: STARTER_SCRIPT_B64,
    evidenceFilesB64: EVIDENCE_FILES_B64,
    force,
  });

  const pySetup = `
import base64, json, sys
from pathlib import Path

cfg = json.loads(sys.stdin.read())
lab = Path(cfg["labDir"])
ev = lab / "evidence"
ev.mkdir(parents=True, exist_ok=True)
marker = lab / ".act1_official_v1"

script_path = lab / "file_detective.py"
if cfg["force"] or not script_path.exists():
    script_path.write_bytes(base64.b64decode(cfg["starterScriptB64"]))

# Seed official evidence files on first run, explicit reset, or upgrade from placeholder files
refresh_evidence = cfg["force"] or not marker.exists()
if refresh_evidence:
    for p in list(ev.iterdir()):
        if p.is_file():
            p.unlink()

for name, b64 in cfg["evidenceFilesB64"].items():
    p = ev / name
    if refresh_evidence or not p.exists():
        p.write_bytes(base64.b64decode(b64))

marker.write_text("official\\n", encoding="utf-8")
`;

  const res = await vm.exec("python3", ["-c", pySetup], {
    input: payload,
    user: "student",
  });
  if (res.exitCode !== 0) {
    throw new Error(`Failed to provision lab files: ${res.stderr || res.stdout}`);
  }

  await vm.exec("chown", ["-R", "1000:1000", LAB_DIR], { user: "root" });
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
    expectedHashes: EXPECTED_HASHES,
    commandResults,
  });

  const pyGrader = `
import hashlib, json, sys
from pathlib import Path

cfg = json.loads(sys.stdin.read())
lab = Path(cfg["labDir"])
ev = lab / "evidence"
script = lab / "file_detective.py"

expected_hashes = cfg["expectedHashes"]
dup_hash = expected_hashes["helpdesk_notes.txt"]
dup_names = ["helpdesk_notes.txt", "notes_backup.txt"]
unique_names = ["network_notes.txt", "settings.json", "workstation_list.csv"]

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
results.append({
    "id": "part2_missing",
    "title": "Part 2a: Clean error for nonexistent folder",
    "passed": rc != 0 and not has_tb and len(combined) > 0,
    "detail": f"exit={rc}: {combined.splitlines()[0] if combined else '(no message)'}"
              if (rc != 0 and not has_tb and combined)
              else f"Expected nonzero exit without traceback. Got exit={rc}, traceback={has_tb}\\n{combined}",
})

# 2b. File instead of folder validation
rc, out, err = run_cli(["evidence/settings.json", "hash"])
combined = (out + "\\n" + err).strip()
has_tb = "Traceback (most recent call last):" in combined
results.append({
    "id": "part2_file",
    "title": "Part 2b: Clean error when given a file path",
    "passed": rc != 0 and not has_tb and len(combined) > 0,
    "detail": f"exit={rc}: {combined.splitlines()[0] if combined else '(no message)'}"
              if (rc != 0 and not has_tb and combined)
              else f"Expected nonzero exit without traceback. Got exit={rc}, traceback={has_tb}\\n{combined}",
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
