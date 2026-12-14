export class GraderTimeoutError extends Error {
  constructor(timeoutMs) {
    super(`Checks timed out after ${Math.round(timeoutMs / 1000)} seconds.`);
    this.name = "GraderTimeoutError";
  }
}

export async function runStreamingGrader(vm, code, { cwd, signal, timeoutMs, input, onResult }) {
  const controller = new AbortController();
  let timedOut = false;

  const onExternalAbort = () => controller.abort(signal.reason);
  if (signal) {
    if (signal.aborted) {
      controller.abort(signal.reason);
    } else {
      signal.addEventListener("abort", onExternalAbort, { once: true });
    }
  }

  let timer = null;
  if (timeoutMs > 0) {
    timer = setTimeout(() => {
      timedOut = true;
      controller.abort(new GraderTimeoutError(timeoutMs));
    }, timeoutMs);
  }

  const combinedSignal = controller.signal;
  combinedSignal.throwIfAborted();

  const process = await vm.spawn("python3", ["-c", code], {
    pty: false, user: "student", cwd, signal: combinedSignal,
  });
  const abort = () => process.kill("SIGKILL");
  combinedSignal.addEventListener("abort", abort, { once: true });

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
    if (combinedSignal.aborted) abort();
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
    if (timedOut) throw new GraderTimeoutError(timeoutMs);
    combinedSignal.throwIfAborted();
    if (end.type !== "exit" || end.code !== 0 || results.length !== 5) {
      throw new Error(stderr.trim() || "The grader stopped before returning all five results.");
    }
    return report;
  } catch (error) {
    if (timedOut) throw new GraderTimeoutError(timeoutMs);
    throw error;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
    combinedSignal.removeEventListener("abort", abort);
    await process.close();
  }
}
