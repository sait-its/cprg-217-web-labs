export async function runStreamingGrader(vm, code, { cwd, signal, input, onResult }) {
  const process = await vm.spawn("python3", ["-c", code], {
    pty: false, user: "student", cwd, signal,
  });
  const abort = () => process.kill("SIGKILL");
  signal?.addEventListener("abort", abort, { once: true });

  const results = [];
  const report = { results };
  const parseLine = (line) => {
    if (!line) return;
    const { result, expectedHashes } = JSON.parse(line);
    if (result) {
      results.push(result);
      onResult(result);
    } else {
      report.expectedHashes = expectedHashes;
    }
  };

  try {
    if (signal?.aborted) abort();
    const stdout = async () => {
      let pending = "";
      for await (const chunk of process.stdout.pipeThrough(new TextDecoderStream())) {
        const lines = (pending + chunk).split("\n");
        pending = lines.pop();
        for (const line of lines) parseLine(line);
      }
      parseLine(pending);
    };
    const stdin = async () => {
      const writer = process.stdin.getWriter();
      try {
        if (input !== undefined) await writer.write(input);
        await writer.close();
      } finally {
        writer.releaseLock();
      }
    };
    const [, stderr, end] = await Promise.all([
      stdout(), new Response(process.stderr).text(), process.ended, stdin(),
    ]);
    signal?.throwIfAborted();
    if (end.type !== "exit" || end.code !== 0 || results.length !== 5) {
      throw new Error(stderr.trim() || "The grader stopped before returning all five results.");
    }
    return report;
  } finally {
    signal?.removeEventListener("abort", abort);
    await process.close();
  }
}
