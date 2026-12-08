const SCRIPT = "/home/student/act3/linux-sys-info.sh";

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

def fail_all(detail):
    print(json.dumps({"results": [{"title": title, "passed": False, "detail": detail} for title in titles]}))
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

        results = []
        for index, title in enumerate(titles):
            if index >= len(commands):
                results.append({
                    "title": title,
                    "passed": False,
                    "detail": f"Missing command {index + 1} of 5. {details[index]}",
                })
                continue

            if line_errors[index]:
                results.append({
                    "title": title,
                    "passed": False,
                    "detail": line_errors[index],
                })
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
            results.append({
                "title": title,
                "passed": bool(passed),
                "detail": "Passed with changing system data and user identities." if passed else details[index],
            })

        if commands:
            env = os.environ.copy()
            env["USER"] = user
            try:
                actual = subprocess.run(["bash", str(script)], env=env, cwd=script.parent, capture_output=True, text=True, timeout=30)
            except subprocess.TimeoutExpired:
                fail_all("The script did not finish within 30 seconds. Remove prompts and check for commands waiting for input.")

            lines_out = actual.stdout.splitlines()
            if actual.returncode != 0 or actual.stderr or len(lines_out) != len(commands):
                msg = (
                    f"Running the script must succeed and produce {len(commands)} output line(s) "
                    f"(one per command) with no errors or extra output."
                )
                for i in range(len(commands)):
                    if results[i]["passed"]:
                        results[i]["passed"] = False
                        results[i]["detail"] = msg
            else:
                cpu_line = ""
                swap_line = ""
                correct_disks = []
                if len(commands) >= 1:
                    cpu = subprocess.run(["lscpu"], capture_output=True, text=True, timeout=15)
                    cpu_line = next((line for line in cpu.stdout.splitlines() if line.strip().startswith("Byte Order:")), "")
                if len(commands) >= 2:
                    swap = subprocess.run(["free", "-h"], capture_output=True, text=True, timeout=15)
                    swap_line = next((line for line in swap.stdout.splitlines() if line.strip().startswith("Swap:")), "")
                if len(commands) >= 3:
                    disk = subprocess.run(["df", "-h"], capture_output=True, text=True, timeout=15)
                    disks = [line.split() for line in disk.stdout.splitlines() if line.startswith("/dev/")]
                    percentages = [int(row[4].rstrip("%")) for row in disks if len(row) >= 6 and re.fullmatch(r"\d+%", row[4])]
                    if percentages:
                        least = min(percentages)
                        correct_disks = [row for row in disks if len(row) >= 6 and row[4] == str(least) + "%"]

                actual_checks = [
                    bool(cpu_line) and lines_out[0].split() == cpu_line.split(),
                    len(commands) >= 2 and bool(swap_line) and lines_out[1].split() == swap_line.split(),
                    len(commands) >= 3 and bool(correct_disks) and lines_out[2].split() in correct_disks,
                    len(commands) >= 4 and lines_out[3] == passwd_row(user),
                    len(commands) >= 5 and lines_out[4] == str(pwd.getpwnam(user).pw_uid),
                ]
                for i in range(len(commands)):
                    if results[i]["passed"] and not actual_checks[i]:
                        results[i]["passed"] = False
                        results[i]["detail"] = "Output line {} does not match the current VM. {}".format(i + 1, details[i])

        print(json.dumps({"results": results}))
except (OSError, UnicodeError, ValueError) as exc:
    fail_all("Unable to check the script: " + str(exc))
`;

export async function runActivity3Checks(vm, { onProgress = () => {} } = {}) {
  onProgress({ current: 1, total: 5, label: "validate the script and its output" });
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 180000);
  try {
    const response = await vm.exec("python3", ["-c", grader], {
      user: "student", cwd: "/home/student/act3", signal: controller.signal,
    });
    if (response.exitCode !== 0) throw new Error(response.stderr || response.stdout);
    return JSON.parse(response.stdout);
  } catch (error) {
    if (controller.signal.aborted) throw new Error("The checks timed out after 3 minutes.");
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
