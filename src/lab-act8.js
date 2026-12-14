import { GraderTimeoutError, runStreamingGrader } from "./check-stream.js";

export const TEMPLATE_DIR = "/usr/share/cprg217/act8";
export const LAB_DIR = "/home/student/act8";

const TITLES = [
  "Secret Hygiene & Redaction",
  "Missing & Corrupt JSON Handling",
  "Config & Preflight Validation Gate",
  "Non-Overwrite Safety",
  "Honest Exit Codes & Happy Path",
];

export async function resetActivity8(vm) {
  const result = await vm.exec(
    "sh",
    ["-c", `mkdir -p "${LAB_DIR}" && cp -a "${TEMPLATE_DIR}/." "${LAB_DIR}/"`],
    { user: "student" }
  );
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

const grader = String.raw`
import contextlib, io, json, sys

real_stdout = sys.stdout
sys.path.insert(0, "/home/student/act8")
import test_rescue

checks = [
    ("Secret Hygiene & Redaction", "test_1_secret_hygiene"),
    ("Missing & Corrupt JSON Handling", "test_2_json_exceptions"),
    ("Config & Preflight Validation Gate", "test_3_validation_gate"),
    ("Non-Overwrite Safety", "test_4_no_overwrite"),
    ("Honest Exit Codes & Happy Path", "test_5_exit_codes_and_happy_path"),
]

for title, fn_name in checks:
    try:
        with contextlib.redirect_stdout(io.StringIO()):
            passed, detail = getattr(test_rescue, fn_name)()
    except Exception as exc:
        passed, detail = False, str(exc)
    real_stdout.write(json.dumps({"result": {"title": title, "passed": bool(passed), "detail": detail}}) + "\n")
    real_stdout.flush()
`;

export async function runActivity8Checks(vm, { onProgress = () => {}, onResult = () => {}, signal } = {}) {
  onProgress({ current: 1, total: 5, label: "running all Activity 8 checks" });
  const completed = [];
  try {
    return await runStreamingGrader(vm, grader, {
      cwd: LAB_DIR,
      signal,
      timeoutMs: 180_000,
      onResult(item) {
        completed.push(item);
        onResult(item);
      },
    });
  } catch (error) {
    if (error instanceof GraderTimeoutError) {
      const timedOut = TITLES.slice(completed.length).map((title) => ({
        title, passed: false, detail: "Checks timed out after 3 minutes.",
      }));
      return { results: completed.concat(timedOut) };
    }
    throw error;
  }
}
