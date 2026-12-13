import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { createKernel, readDistroHeader } from "unkernel/node";

const [origin, entry] = process.argv.slice(2);
assert(origin && entry, "Usage: node scripts/test-oci-image.mjs <origin> <main JS filename>");

async function fetchReady(path) {
  for (let attempt = 0; attempt < 20; attempt++) {
    try {
      const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(1000) });
      if (response.ok) return response;
      await response.body?.cancel();
      throw new Error(`${path} returned HTTP ${response.status}`);
    } catch (error) {
      if (attempt === 19) throw error;
      await delay(250);
    }
  }
}

const bundle = await (await fetchReady(`/assets/${entry}`)).text();
const [imagePath] = bundle.match(/\/distros\/debian-[\w.-]+-[a-f0-9]{64}\.erofs/) ?? [];
assert(imagePath, "The web bundle must reference a content-addressed VM image.");

const distro = new URL(imagePath, origin);
const block = new URL(distro);
block.searchParams.set("kwb", "1");

async function getRange(url, start) {
  const end = start + 135;
  const response = await fetch(url, {
    headers: { Range: `bytes=${start}-${end}` },
    signal: AbortSignal.timeout(10_000),
  });
  const bytes = new Uint8Array(await response.arrayBuffer());
  assert.equal(response.status, 206, `Expected a partial response for ${url}`);
  const range = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(response.headers.get("content-range"));
  assert(range && Number(range[1]) === start && Number(range[2]) === end, `Invalid range for ${url}`);
  assert.equal(bytes.length, end - start + 1);
  const etag = response.headers.get("etag");
  assert(etag, `Missing ETag for ${url}`);
  return { bytes, size: Number(range[3]), etag };
}

const head = await getRange(distro, 0);
const range = await getRange(block, 4 * 1024 * 1024);
assert.equal(range.size, head.size);
assert.equal(range.etag, head.etag, "Range URL must use the same ETag as the base image.");
assert(readDistroHeader(head.bytes, head.size), "Invalid VM image header.");

const vm = await createKernel({ distro: distro.href, worker: true });
try {
  const result = await vm.exec("python3", ["-c", "import encodings, sys; print(sys.version.split()[0])"], {
    user: "student",
    signal: AbortSignal.timeout(45_000),
  });
  assert.equal(result.exitCode, 0, result.stderr || "Python failed to start in the packaged image.");
  console.log(`OCI smoke passed for ${imagePath} (guest Python ${result.stdout.trim()}).`);
} finally {
  await vm.stop();
}
