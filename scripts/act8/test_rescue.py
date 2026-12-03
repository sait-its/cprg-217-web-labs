import csv
import json
import os
import subprocess
import sys
import tempfile
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
SCRIPT = BASE_DIR / "report_runner.py"
LOG_FILE = BASE_DIR / "logs" / "runner.log"


def run_runner(args: list[str], token: str | None) -> tuple[subprocess.CompletedProcess, str]:
    env = os.environ.copy()
    if token is None:
        env.pop("REPORT_API_TOKEN", None)
    else:
        env["REPORT_API_TOKEN"] = token

    before_size = LOG_FILE.stat().st_size if LOG_FILE.exists() else 0
    result = subprocess.run(
        [sys.executable, str(SCRIPT), *args],
        capture_output=True,
        text=True,
        env=env,
    )
    new_log = ""
    if LOG_FILE.exists():
        new_log = LOG_FILE.read_text(encoding="utf-8")[before_size:]
    return result, new_log


def write_sample_env(tmp: Path) -> tuple[Path, Path]:
    in_dir = tmp / "input"
    out_dir = tmp / "output"
    in_dir.mkdir()
    out_dir.mkdir()
    (in_dir / "alpha.txt").write_text("line1\nline2\n", encoding="utf-8")
    (in_dir / "beta.txt").write_text("a\nb\nc\n", encoding="utf-8")
    return in_dir, out_dir


def test_1_secret_hygiene() -> tuple[bool, str]:
    src = SCRIPT.read_text(encoding="utf-8")
    if "SUPER-SECRET-PROD-TOKEN-999" in src:
        return False, "Hardcoded secret still exists in report_runner.py."

    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        in_dir, out_dir = write_sample_env(tmp)
        cfg = tmp / "valid.json"
        cfg.write_text(json.dumps({
            "input_dir": str(in_dir),
            "output_dir": str(out_dir),
            "report_name": "out.csv",
            "max_files": 10,
        }), encoding="utf-8")

        res_no_tok, _ = run_runner([str(cfg)], token=None)
        if res_no_tok.returncode != 2 or (out_dir / "out.csv").exists():
            return False, f"Expected exit 2 and no report when token missing (got {res_no_tok.returncode})."

        secret = "TEST-SECRET-TOKEN-789"
        res_ok, new_log = run_runner([str(cfg)], token=secret)
        if res_ok.returncode != 0:
            return False, f"Expected exit 0 with valid token (got {res_ok.returncode})."
        if secret in res_ok.stdout or secret in res_ok.stderr or secret in new_log:
            return False, "Secret token leaked into stdout, stderr, or runner.log."

    return True, "Token read from env, missing token rejected, and logs redacted."


def test_2_json_exceptions() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        missing = tmp / "does_not_exist.json"
        res_miss, log_miss = run_runner([str(missing)], token="VALID-TOK")
        if res_miss.returncode != 2 or "Traceback" in res_miss.stderr or "ERROR" not in log_miss:
            return False, f"Missing config should exit 2, log ERROR, no traceback (got {res_miss.returncode})."

        bad_json = tmp / "corrupt.json"
        bad_json.write_text("{not valid json", encoding="utf-8")
        res_bad, log_bad = run_runner([str(bad_json)], token="VALID-TOK")
        if res_bad.returncode != 2 or "Traceback" in res_bad.stderr or "ERROR" not in log_bad:
            return False, f"Corrupt JSON should exit 2, log ERROR, no traceback (got {res_bad.returncode})."

    return True, "Missing and corrupt JSON configs handled cleanly with exit 2."


def test_3_validation_gate() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        in_dir, out_dir = write_sample_env(tmp)

        bad_cases = [
            ("non-int max_files", {"input_dir": str(in_dir), "output_dir": str(out_dir), "report_name": "r1.csv", "max_files": "ten"}),
            ("out-of-range max_files", {"input_dir": str(in_dir), "output_dir": str(out_dir), "report_name": "r2.csv", "max_files": 0}),
            ("missing input_dir", {"input_dir": str(tmp / "nope"), "output_dir": str(out_dir), "report_name": "r3.csv", "max_files": 10}),
            ("path traversal report_name", {"input_dir": str(in_dir), "output_dir": str(out_dir), "report_name": "../escape.csv", "max_files": 10}),
            ("file count exceeds max_files", {"input_dir": str(in_dir), "output_dir": str(out_dir), "report_name": "r5.csv", "max_files": 1}),
        ]

        for label, payload in bad_cases:
            cfg = tmp / "case.json"
            cfg.write_text(json.dumps(payload), encoding="utf-8")
            res, _ = run_runner([str(cfg)], token="VALID-TOK")
            if res.returncode != 2:
                return False, f"Case '{label}' expected exit 2, got {res.returncode}."
            if list(out_dir.iterdir()):
                return False, f"Case '{label}' created output despite validation failure."

    return True, "All 5 invalid configuration/preflight cases rejected safely."


def test_4_no_overwrite() -> tuple[bool, str]:
    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        in_dir, out_dir = write_sample_env(tmp)
        existing = out_dir / "existing.csv"
        existing.write_text("KEEP-ME-INTACT", encoding="utf-8")

        cfg = tmp / "overwrite.json"
        cfg.write_text(json.dumps({
            "input_dir": str(in_dir),
            "output_dir": str(out_dir),
            "report_name": "existing.csv",
            "max_files": 10,
        }), encoding="utf-8")

        res, _ = run_runner([str(cfg)], token="VALID-TOK")
        if res.returncode != 2:
            return False, f"Expected exit 2 when report exists (got {res.returncode})."
        if existing.read_text(encoding="utf-8") != "KEEP-ME-INTACT":
            return False, "Existing report file was overwritten!"

    return True, "Existing report protected and left completely unchanged."


def test_5_exit_codes_and_happy_path() -> tuple[bool, str]:
    res_usage, _ = run_runner([], token="VALID-TOK")
    if res_usage.returncode != 2:
        return False, f"Missing CLI argument should exit 2 (got {res_usage.returncode})."

    with tempfile.TemporaryDirectory() as d:
        tmp = Path(d)
        in_dir, out_dir = write_sample_env(tmp)
        cfg = tmp / "good.json"
        cfg.write_text(json.dumps({
            "input_dir": str(in_dir),
            "output_dir": str(out_dir),
            "report_name": "final.csv",
            "max_files": 5,
        }), encoding="utf-8")

        res, new_log = run_runner([str(cfg)], token="VALID-TOK")
        report = out_dir / "final.csv"
        if res.returncode != 0 or not report.exists():
            return False, f"Valid run failed (exit {res.returncode}, report exists={report.exists()})."

        with report.open(encoding="utf-8") as f:
            rows = list(csv.reader(f))
        expected = [["filename", "line_count"], ["alpha.txt", "2"], ["beta.txt", "3"]]
        if rows != expected:
            return False, f"CSV contents mismatch: got {rows}."
        if "INFO" not in new_log:
            return False, "Expected INFO log entry in runner.log on successful run."

    return True, "CLI usage exit code, valid CSV report, and INFO logging verified."


def main() -> None:
    tests = [
        ("Test 1 – Secret Hygiene & Redaction", test_1_secret_hygiene),
        ("Test 2 – Missing & Corrupt JSON Handling", test_2_json_exceptions),
        ("Test 3 – Config & Preflight Validation Gate", test_3_validation_gate),
        ("Test 4 – Non-Overwrite Safety", test_4_no_overwrite),
        ("Test 5 – Honest Exit Codes & Happy Path", test_5_exit_codes_and_happy_path),
    ]
    passed = 0
    print("=== Broken Automation Rescue Checker ===")
    for name, fn in tests:
        ok, detail = fn()
        status = "PASS" if ok else "FAIL"
        if ok:
            passed += 1
        print(f"[{status}] {name}: {detail}")
    print(f"\nScore: {passed} / {len(tests)}")


if __name__ == "__main__":
    main()
