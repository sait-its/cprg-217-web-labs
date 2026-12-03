const SCRIPT = "/home/student/act3/linux-sys-info.sh";

const grader = String.raw`
import json, os, pwd, re, shlex, subprocess, sys, tempfile
from pathlib import Path

script = Path("/home/student/act3/linux-sys-info.sh")
titles = ["CPU byte order", "Human-readable swap row", "Lowest device filesystem usage", "Current user's passwd entry", "Current user's UID"]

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
    if len(commands) != 5:
        fail_all("Write exactly five one-line commands, in the required order. Blank lines and comments are allowed.")
    parsed = []
    for command in commands:
        if command.endswith("\\"):
            fail_all("Each task must be a complete command on one line.")
        lexer = shlex.shlex(command, posix=True, punctuation_chars=";&|")
        lexer.whitespace_split = True
        lexer.commenters = "#"
        tokens = list(lexer)
        if any(token in (";", ";;", "&&", "||", "&", ";&", ";;&") for token in tokens):
            fail_all("Use one command or pipeline per line without command separators.")
        parsed.append(tokens)
    syntax = subprocess.run(["bash", "-n", str(script)], capture_output=True, text=True, timeout=15)
    if syntax.returncode:
        fail_all("Bash syntax error: " + syntax.stderr.strip())

    fifth_tokens = parsed[4]
    uses_cut = "|" in fifth_tokens and any(Path(token).name == "cut" for token in fifth_tokens[fifth_tokens.index("|") + 1:])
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
        details = [
            "Use lscpu to output the Byte Order line.",
            "Use free -h to output only the Swap row.",
            "Use df -h to output the /dev/ filesystem with the lowest usage percentage.",
            "Output the current user's complete /etc/passwd entry dynamically.",
            "Pipe the current user's passwd entry into cut and output only field 3.",
        ]
        results = []
        for index, (title, command) in enumerate(zip(titles, commands)):
            passed = index != 4 or uses_cut
            for variant in (0, 1):
                env = os.environ.copy()
                env["PATH"] = str(mock) + ":" + env.get("PATH", "/usr/bin:/bin")
                env["LAB_FIXTURE"] = str(variant)
                env["USER"] = user if variant == 0 else alternate.pw_name
                try:
                    executed = subprocess.run(["bash", "-c", command], env=env, cwd=script.parent, capture_output=True, text=True, timeout=15)
                    output = executed.stdout.splitlines()
                    passed = (passed and executed.returncode == 0 and not executed.stderr
                              and len(output) == 1
                              and output[0].split() == expected[index][variant].split())
                except subprocess.TimeoutExpired:
                    passed = False
            results.append({"title": title, "passed": bool(passed), "detail": "Passed with changing system data and user identities." if passed else details[index]})

        env = os.environ.copy()
        env["USER"] = user
        try:
            actual = subprocess.run(["bash", str(script)], env=env, cwd=script.parent, capture_output=True, text=True, timeout=30)
        except subprocess.TimeoutExpired:
            fail_all("The script did not finish within 30 seconds. Remove prompts and check for commands waiting for input.")
        lines_out = actual.stdout.splitlines()
        if actual.returncode != 0 or actual.stderr or len(lines_out) != 5:
            fail_all("Running the script must succeed and produce exactly five output lines with no errors or extra output.")
        cpu = subprocess.run(["lscpu"], capture_output=True, text=True, timeout=15)
        swap = subprocess.run(["free", "-h"], capture_output=True, text=True, timeout=15)
        disk = subprocess.run(["df", "-h"], capture_output=True, text=True, timeout=15)
        cpu_line = next((line for line in cpu.stdout.splitlines() if line.strip().startswith("Byte Order:")), "")
        swap_line = next((line for line in swap.stdout.splitlines() if line.strip().startswith("Swap:")), "")
        disks = [line.split() for line in disk.stdout.splitlines() if line.startswith("/dev/")]
        percentages = [int(row[4].rstrip("%")) for row in disks if len(row) >= 6 and re.fullmatch(r"\d+%", row[4])]
        if not cpu_line or not swap_line or not percentages:
            fail_all("Could not determine the VM's CPU, swap, or device filesystem information.")
        least = min(percentages)
        correct_disks = [row for row in disks if len(row) >= 6 and row[4] == str(least) + "%"]
        actual_expected = [
            lines_out[0].split() == cpu_line.split(),
            lines_out[1].split() == swap_line.split(),
            lines_out[2].split() in correct_disks,
            lines_out[3] == passwd_row(user),
            lines_out[4] == str(pwd.getpwnam(user).pw_uid),
        ]
        for i, valid in enumerate(actual_expected):
            if not valid:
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
