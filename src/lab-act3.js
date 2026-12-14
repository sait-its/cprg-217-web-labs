import { GraderTimeoutError, runStreamingGrader } from "./check-stream.js";

export const TEMPLATE_DIR = "/usr/share/cprg217/act3";
export const LAB_DIR = "/home/student/act3";

export async function resetActivity3(vm) {
  const result = await vm.exec(
    "sh",
    ["-c", `mkdir -p "${LAB_DIR}" && cp -a "${TEMPLATE_DIR}/." "${LAB_DIR}/" && chmod 755 "${LAB_DIR}/linux-sys-info.sh"`],
    { user: "student" }
  );
  if (result.exitCode !== 0) {
    throw new Error(`Failed to reset Activity 3 files: ${result.stderr || result.stdout}`);
  }
}

const grader = String.raw`
import json, os, pwd, re, shlex, subprocess, sys, tempfile
from pathlib import Path

script = Path("/home/student/act3/linux-sys-info.sh")
titles = [
    "CPU byte order",
    "Human-readable swap row",
    "Lowest device filesystem usage",
    "Current user's passwd entry",
    "Current user's UID",
]
details = [
    "Use lscpu to output the Byte Order line.",
    "Use free -h to output only the Swap row.",
    "Use df -h to output the /dev/ filesystem with the lowest usage percentage.",
    "Output the current user's complete /etc/passwd entry dynamically.",
    "Pipe the current user's passwd entry into cut and output only field 3.",
]

completed = 0

def emit(title, passed, detail):
    global completed
    completed += 1
    print(json.dumps({"result": {"title": title, "passed": bool(passed), "detail": detail}}), flush=True)

def fail_all(detail):
    for title in titles[completed:]:
        emit(title, False, detail)
    sys.exit()


try:
    if not script.is_file():
        fail_all("The file ~/act3/linux-sys-info.sh does not exist. Create and save it before running the checks.")
    source = script.read_text(encoding="utf-8")
    lines = source.splitlines()
    if not lines or lines[0] != "#!/usr/bin/env bash":
        fail_all("The first line must be #!/usr/bin/env bash.")
    commands = [line.strip() for line in lines[1:] if line.strip() and not line.lstrip().startswith("#")]
    if len(commands) > 5:
        fail_all("Write at most five one-line commands, in the required order. Blank lines and comments are allowed.")

    syntax = subprocess.run(["bash", "-n", str(script)], capture_output=True, text=True, timeout=15)
    if syntax.returncode:
        fail_all("Bash syntax error: " + syntax.stderr.strip())

    parsed = []
    line_errors = []
    for command in commands:
        if command.endswith("\\"):
            parsed.append(None)
            line_errors.append("Each task must be a complete command on one line.")
            continue
        lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|")
        lexer.whitespace_split = True
        lexer.commenters = "#"
        tokens = list(lexer)
        if any(token in (";", ";;", "&&", "||", "&", ";&", ";;&") for token in tokens):
            parsed.append(None)
            line_errors.append("Use one command or pipeline per line without command separators.")
            continue
        parsed.append(tokens)
        line_errors.append(None)

    user = pwd.getpwuid(os.getuid()).pw_name
    alternate = next((entry for entry in pwd.getpwall() if entry.pw_name != user), None)
    if alternate is None:
        fail_all("The VM does not have a second account for the dynamic-user check.")

    def passwd_row(username):
        with open("/etc/passwd", encoding="utf-8") as passwd:
            return next(line.rstrip("\n") for line in passwd if line.split(":", 1)[0] == username)

    output_error = None
    lines_out = []
    if commands:
        env = os.environ.copy()
        env["USER"] = user
        try:
            actual = subprocess.run(["bash", str(script)], env=env, cwd=script.parent, capture_output=True, text=True, timeout=30)
        except subprocess.TimeoutExpired:
            fail_all("The script did not finish within 30 seconds. Remove prompts and check for commands waiting for input.")

        lines_out = actual.stdout.splitlines()
        if actual.returncode != 0 or actual.stderr or len(lines_out) != len(commands):
            output_error = (
                f"Running the script must succeed and produce {len(commands)} output line(s) "
                f"(one per command) with no errors or extra output."
            )

    def matches_vm(index, line):
        if index == 0:
            cpu = subprocess.run(["lscpu"], capture_output=True, text=True, timeout=15)
            cpu_line = next((row for row in cpu.stdout.splitlines() if row.strip().startswith("Byte Order:")), "")
            return bool(cpu_line) and line.split() == cpu_line.split()
        if index == 1:
            swap = subprocess.run(["free", "-h"], capture_output=True, text=True, timeout=15)
            swap_line = next((row for row in swap.stdout.splitlines() if row.strip().startswith("Swap:")), "")
            return bool(swap_line) and line.split() == swap_line.split()
        if index == 2:
            disk = subprocess.run(["df", "-h"], capture_output=True, text=True, timeout=15)
            disks = [row.split(maxsplit=5) for row in disk.stdout.splitlines() if row.startswith("/dev/")]
            disks = [row for row in disks if len(row) == 6 and re.fullmatch(r"\d+%", row[4])]
            submitted = line.split(maxsplit=5)
            if not disks or len(submitted) != 6:
                return False
            least = min(int(row[4][:-1]) for row in disks)
            # Used and available space can change between the script and this df run.
            return any(
                int(row[4][:-1]) == least
                and submitted[:2] == row[:2]
                and submitted[4:] == row[4:]
                for row in disks
            )
        if index == 3:
            return line == passwd_row(user)
        return line == str(pwd.getpwnam(user).pw_uid)

    with tempfile.TemporaryDirectory(prefix=".act3-check-", dir=Path.home()) as tmp:
        mock = Path(tmp)
        fixtures = {
            "lscpu": ["Architecture: aarch64\nByte Order: Little Endian\n", "Architecture: aarch64\nByte Order: Big Endian\n"],
            "free": ["               total used free\nMem: 8Gi 4Gi 4Gi\nSwap: 3Gi 1Gi 2Gi\n", "               total used free\nMem: 7Gi 2Gi 5Gi\nSwap: 9Gi 4Gi 5Gi\n"],
            "df": ["Filesystem Size Used Avail Use% Mounted on\n/dev/mocka 10G 6G 4G 60% /a\n/dev/mockb 10G 1G 9G 10% /b\n", "Filesystem Size Used Avail Use% Mounted on\n/dev/mockc 10G 2G 8G 20% /c\n/dev/mockd 10G 7G 3G 70% /d\n"],
        }
        for name, values in fixtures.items():
            fixture = mock / name
            fixture.write_text("#!/bin/bash\ncase \"$LAB_FIXTURE\" in\n0) printf %s " + shlex.quote(values[0]) + " ;;\n1) printf %s " + shlex.quote(values[1]) + " ;;\nesac\n")
            fixture.chmod(0o755)
        for name in ("whoami", "id"):
            fixture = mock / name
            if name == "whoami":
                body = 'printf "%s\n" "$USER"'
            else:
                body = 'case "$*" in "-un"|"-nu"|"-u -n"|"-n -u") printf "%s\n" "$USER" ;; *) exec /usr/bin/id "$@" ;; esac'
            fixture.write_text("#!/bin/bash\n" + body + "\n")
            fixture.chmod(0o755)

        expected = [
            ["Byte Order: Little Endian", "Byte Order: Big Endian"],
            ["Swap: 3Gi 1Gi 2Gi", "Swap: 9Gi 4Gi 5Gi"],
            ["/dev/mockb 10G 1G 9G 10% /b", "/dev/mockc 10G 2G 8G 20% /c"],
            [passwd_row(user), passwd_row(alternate.pw_name)],
            [str(pwd.getpwnam(user).pw_uid), str(alternate.pw_uid)],
        ]

        for index, title in enumerate(titles):
            if index >= len(commands):
                emit(title, False, f"Missing command {index + 1} of 5. {details[index]}")
                continue

            if line_errors[index]:
                emit(title, False, line_errors[index])
                continue

            command = commands[index]
            tokens = parsed[index]
            uses_cut = (
                index != 4
                or ("|" in tokens and any(Path(token).name == "cut" for token in tokens[tokens.index("|") + 1:]))
            )
            passed = uses_cut
            for variant in (0, 1):
                env = os.environ.copy()
                env["PATH"] = str(mock) + ":" + env.get("PATH", "/usr/bin:/bin")
                env["LAB_FIXTURE"] = str(variant)
                env["USER"] = user if variant == 0 else alternate.pw_name
                try:
                    executed = subprocess.run(["bash", "-c", command], env=env, cwd=script.parent, capture_output=True, text=True, timeout=15)
                    output = executed.stdout.splitlines()
                    passed = (
                        passed
                        and executed.returncode == 0
                        and not executed.stderr
                        and len(output) == 1
                        and output[0].split() == expected[index][variant].split()
                    )
                except subprocess.TimeoutExpired:
                    passed = False
            detail = details[index]
            if passed:
                if output_error:
                    passed = False
                    detail = output_error
                elif matches_vm(index, lines_out[index]):
                    detail = "Passed with changing system data and user identities."
                else:
                    passed = False
                    detail = "Output line {} does not match the current VM. {}".format(index + 1, details[index])
            emit(title, passed, detail)
except (OSError, UnicodeError, ValueError) as exc:
    fail_all("Unable to check the script: " + str(exc))
`;

export async function runActivity3Checks(vm, { onProgress = () => {}, onResult = () => {}, signal } = {}) {
  onProgress({ current: 1, total: 5, label: "validate the script and its output" });
  try {
    return await runStreamingGrader(vm, grader, {
      cwd: "/home/student/act3", signal, timeoutMs: 180_000, onResult,
    });
  } catch (error) {
    if (error instanceof GraderTimeoutError) throw new Error("The checks timed out after 3 minutes.");
    throw error;
  }
}
