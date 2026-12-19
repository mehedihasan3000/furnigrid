import type { Request, Response } from "express";

type WriteCallback = (error?: Error | null) => void;

function toBuffer(chunk: unknown, encoding?: unknown): Buffer | null {
  if (typeof chunk === "string") {
    const cast = typeof encoding === "string" ? (encoding as BufferEncoding) : "utf8";
    return Buffer.from(chunk, cast);
  }
  if (Buffer.isBuffer(chunk)) return chunk;
  if (chunk instanceof Uint8Array) return Buffer.from(chunk);
  return null;
}

function callbackOf(encoding: unknown, callback: unknown): WriteCallback | undefined {
  if (typeof encoding === "function") return encoding as WriteCallback;
  if (typeof callback === "function") return callback as WriteCallback;
  return undefined;
}

/**
 * Better Auth's sign-in/sign-up JSON includes the raw session token
 * (`{ token, user }`) alongside the HttpOnly cookie. The browser never needs
 * that value, so remove the top-level `token` field before the credential
 * response leaves the API. Only credential POSTs install this wrapper, and
 * non-JSON bodies pass through unchanged.
 */
export function stripSessionToken(req: Request, res: Response): void {
  if (req.method !== "POST") return;

  const chunks: Buffer[] = [];
  const originalWriteHead = res.writeHead.bind(res);
  const originalWrite = res.write.bind(res);
  const originalEnd = res.end.bind(res);

  res.writeHead = ((...args: Parameters<Response["writeHead"]>) => {
    if (!res.headersSent) res.removeHeader("content-length");
    return originalWriteHead(...args);
  }) as Response["writeHead"];

  res.write = ((chunk: unknown, encoding?: unknown, callback?: unknown) => {
    const buffer = toBuffer(chunk, encoding);
    if (buffer) chunks.push(buffer);
    const done = callbackOf(encoding, callback);
    if (done) done();
    return true;
  }) as Response["write"];

  res.end = ((chunk?: unknown, encoding?: unknown, callback?: unknown) => {
    if (typeof chunk !== "function") {
      const buffer = toBuffer(chunk, encoding);
      if (buffer) chunks.push(buffer);
    }
    const done =
      typeof chunk === "function" ? (chunk as WriteCallback) : callbackOf(encoding, callback);
    if (!res.headersSent) res.removeHeader("content-length");

    let body = Buffer.concat(chunks);
    try {
      const parsed: unknown = JSON.parse(body.toString("utf8"));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && "token" in parsed) {
        delete (parsed as Record<string, unknown>).token;
        body = Buffer.from(JSON.stringify(parsed), "utf8");
      }
    } catch {
      // Non-JSON responses pass through untouched.
    }

    if (done) return originalEnd(body, done);
    return originalEnd(body);
  }) as Response["end"];
}
