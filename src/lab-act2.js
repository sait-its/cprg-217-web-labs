const SCRIPT = "/home/student/act2/create-workspace.sh";

const grader = String.raw`
import json, os, re, subprocess, sys, tempfile
from pathlib import Path

script = Path("/home/student/act2/create-workspace.sh")
check = int(sys.argv[1])

def run(args, cwd):
    return subprocess.run([str(script), *args], cwd=cwd, capture_output=True,
                          text=True, timeout=30)

def result(passed, detail):
    print(json.dumps({"passed": bool(passed), "detail": detail}))

try:
    if not os.access(script, os.X_OK):
        result(False, "Make the script executable with chmod +x ~/act2/create-workspace.sh.")
        sys.exit()
    with tempfile.TemporaryDirectory(prefix=".act2-check-", dir=Path.home()) as tmp:
        root = Path(tmp)
        if check == 0:
            missing = run(["OnlyOneArg"], root)
            extra = run(["One", str(root / "extra"), "Third"], root)
            dest = root / "projects"
            created = run(["HelpdeskPortal", str(dest)], root)
            passed = (missing.returncode != 0 and extra.returncode != 0
                      and "usage" in (missing.stdout + missing.stderr).lower()
                      and not (root / "extra").exists()
                      and created.returncode == 0 and (dest / "HelpdeskPortal").is_dir())
            result(passed, "Checked missing and extra arguments, usage message, and a valid project name and destination."
                   if passed else "Expected a usage message and nonzero exit for incorrect argument counts, and successful creation using both arguments.")
        elif check == 1:
            source = script.read_text(encoding="utf-8")
            code = "\n".join(line.split("#", 1)[0] for line in source.splitlines())
            has_loop = bool(re.search(r"\b(for|while|until)\b", code))
            dest = root / "projects"
            completed = run(["HelpdeskPortal", str(dest)], root)
            project = dest / "HelpdeskPortal"
            folders = all((project / name).is_dir() for name in ("documents", "scripts", "output"))
            passed = completed.returncode == 0 and folders and has_loop
            result(passed, "All three folders exist and a loop is present in the script."
                   if passed else "Expected documents, scripts, and output folders and a loop in the script.")
        elif check == 2:
            dest = root / "Class Projects"
            completed = run(["Campus Network Upgrade", str(dest)], root)
            project = dest / "Campus Network Upgrade"
            passed = (completed.returncode == 0 and project.is_dir()
                      and all((project / name).is_dir() for name in ("documents", "scripts", "output"))
                      and sorted(p.name for p in dest.iterdir()) == ["Campus Network Upgrade"])
            result(passed, "A single workspace and its three folders were created with spaces in both arguments."
                   if passed else "Expected one Campus Network Upgrade workspace inside Class Projects with all three folders.")
        elif check == 3:
            dest = root / "projects"
            name = "ReportTest"
            completed = run([name, str(dest)], root)
            readme = dest / name / "README.txt"
            content = readme.read_text(encoding="utf-8") if readme.is_file() else ""
            date = bool(re.search(r"\b(?:19|20)\d{2}\b", content))
            clock = bool(re.search(r"\b\d{1,2}:\d{2}", content))
            folders = all(re.search(r"\b" + folder + r"\b", content, re.I)
                          for folder in ("documents", "scripts", "output"))
            passed = completed.returncode == 0 and name in content and date and clock and folders
            result(passed, "README.txt contains the project name, a date and time, and the three folder names."
                   if passed else "Expected README.txt to contain the supplied project name, a creation date and time, and all three folder descriptions.")
        else:
            dest = root / "projects"
            project = dest / "Existing Project"
            project.mkdir(parents=True)
            readme = project / "README.txt"
            readme.write_text("Personal note\n", encoding="utf-8")
            completed = run(["Existing Project", str(dest)], root)
            message = (completed.stdout + completed.stderr).lower()
            passed = (completed.returncode == 1 and readme.read_text(encoding="utf-8") == "Personal note\n"
                      and sorted(p.name for p in project.iterdir()) == ["README.txt"]
                      and "exist" in message)
            result(passed, "The script exited with status 1, reported the existing workspace, and preserved its files."
                   if passed else "Expected exit 1, an existing-workspace message, and no changes to the existing workspace.")
except subprocess.TimeoutExpired:
    result(False, "The script did not finish within 30 seconds. Check for prompts or an infinite loop.")
except (OSError, UnicodeError) as exc:
    result(False, "Could not complete the check: " + str(exc))
`;

export async function runActivity2Checks(vm, { onProgress = () => {}, onResult = () => {} } = {}) {
  const exists = await vm.exec("test", ["-f", SCRIPT], { user: "student" });
  if (exists.exitCode !== 0) {
    throw new Error("The file ~/act2/create-workspace.sh does not exist. Create and save it before running the checks.");
  }

  const titles = [
    "Arguments and variables",
    "Standard subfolders and loop",
    "Spaces in project name and destination",
    "Personalized README.txt",
    "Existing workspace protection",
  ];
  const results = [];
  for (const [index, title] of titles.entries()) {
    onProgress({ current: index + 1, total: titles.length, label: title });
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 90000);
    try {
      const response = await vm.exec("python3", ["-c", grader, String(index)], {
        user: "student", cwd: "/home/student/act2", signal: controller.signal,
      });
      if (response.exitCode !== 0) throw new Error(response.stderr || response.stdout);
      results.push({ title, ...JSON.parse(response.stdout) });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      results.push({ title, passed: false, detail: "The check timed out after 90 seconds." });
    } finally {
      clearTimeout(timer);
    }
    onResult(results.at(-1));
  }
  return { results };
}
