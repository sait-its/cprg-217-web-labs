import { migrateDataDisk } from "unkernel/web";

self.addEventListener("message", async () => {
  try {
    const result = await migrateDataDisk({
      onProgress: (p) => {
        self.postMessage({ type: "progress", done: p.done, total: p.total });
      },
    });
    self.postMessage({ type: "done", result });
  } catch (err) {
    self.postMessage({
      type: "error",
      name: err?.name ?? "Error",
      message: err?.message ?? String(err),
    });
  }
});
