function wait(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted();
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", cancel);
      resolve();
    }, ms);
    function cancel() {
      clearTimeout(timer);
      reject(signal.reason);
    }
    signal.addEventListener("abort", cancel, { once: true });
  });
}

// Only repeat playback GETs. Preserve denials for the session handler and
// never retry a play report here or count a partial transfer as a full part.
export async function requestPart(url: string, signal: AbortSignal): Promise<{
  status: number; bytes: ArrayBuffer; receipt: string | null;
}> {
  const delays = [200, 600];
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetch(url, { cache: "no-store", signal });
      const { status } = response;
      if (status === 200) {
        const bytes = await response.arrayBuffer();
        signal.throwIfAborted();
        if (!bytes.byteLength) throw new Error("Empty audio response");
        return { status, bytes, receipt: response.headers.get("X-Play-Receipt") };
      }
      void response.body?.cancel().catch(() => {});
      if (attempt === delays.length || (status !== 408 && (status < 500 || status >= 600))) {
        return { status, bytes: new ArrayBuffer(0), receipt: null };
      }
    } catch (error) {
      signal.throwIfAborted();
      if (attempt === delays.length) throw error;
    }
    await wait(delays[attempt], signal);
  }
}
