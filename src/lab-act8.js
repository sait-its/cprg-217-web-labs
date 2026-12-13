export const TEMPLATE_DIR = "/usr/share/cprg217/act8";
export const LAB_DIR = "/home/student/act8";

export async function resetActivity8(vm) {
  const result = await vm.exec(
    "sh",
    ["-c", `mkdir -p "${LAB_DIR}" && cp -a "${TEMPLATE_DIR}/." "${LAB_DIR}/"`],
    { user: "student" }
  );
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

export async function runActivity8Checks(vm, { onProgress = () => {}, onResult = () => {} } = {}) {
  const names = [
    "Secret Hygiene & Redaction",
    "Missing & Corrupt JSON Handling",
    "Config & Preflight Validation Gate",
    "Non-Overwrite Safety",
    "Honest Exit Codes & Happy Path",
  ];
  const results = [];
  for (const [index, title] of names.entries()) {
    onProgress({ current: index + 1, total: names.length, label: title });
    const code = `
import json, sys
sys.path.insert(0, "/home/student/act8")
import test_rescue
try:
    passed, detail = getattr(test_rescue, "test_${index + 1}_" + [
        "secret_hygiene", "json_exceptions", "validation_gate",
        "no_overwrite", "exit_codes_and_happy_path"
    ][${index}])()
    print(json.dumps({"passed": passed, "detail": detail}))
except Exception as exc:
    print(json.dumps({"passed": False, "detail": str(exc)}))
`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const result = await vm.exec("python3", ["-c", code], {
        user: "student", cwd: "/home/student/act8", signal: controller.signal,
      });
      if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
      results.push({ title, ...JSON.parse(result.stdout) });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      results.push({ title, passed: false, detail: "Check timed out after 3 minutes." });
    } finally {
      clearTimeout(timer);
    }
    onResult(results.at(-1));
  }
  return { results };
}
