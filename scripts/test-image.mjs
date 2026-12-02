import path from "node:path";
import { fileURLToPath } from "node:url";
import { createKernel } from "unkernel/node";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const distroPath = path.resolve(__dirname, "../public/distros/debian-trixie.erofs");

console.log("Booting", distroPath);
const t0 = Date.now();
const vm = await createKernel({ distro: distroPath });

try {
  const res = await vm.exec("/bin/bash", [
    "-lc",
    [
      "set -o pipefail",
      'grep -E "^(PRETTY_NAME|VERSION_CODENAME)=" /etc/os-release',
      "bash --version | head -n 1",
      "grep --version | head -n 1",
      "python --version",
      "nano --version | head -n 1",
      "vim --version | head -n 1",
      "tree --version",
      "lscpu | grep 'Architecture'",
      "grep -c '^processor' /proc/cpuinfo",
      "free -h | grep '^Swap:'",
      "df -h | grep '/$'",
      "cut -d: -f1 /etc/passwd | grep -x student",
      "cd /home/student/act1 && tree . && python file_detective.py evidence hash",
    ].join(" && "),
  ]);

  console.log(`\n--- Exec succeeded in ${Date.now() - t0} ms (exitCode=${res.exitCode}) ---`);
  console.log(res.stdout);
  if (res.stderr) console.error("[stderr]", res.stderr);
  if (res.exitCode !== 0) process.exitCode = res.exitCode;
} finally {
  await vm.stop();
}
