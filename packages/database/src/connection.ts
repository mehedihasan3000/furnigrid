/**
 * Normalizes a Postgres connection string for `pg`.
 *
 * pg emits a security warning whenever `sslmode` is `require`, `prefer`, or
 * `verify-ca`, because libpq is changing their meaning in a future major.
 * Today all three behave like `verify-full`, so we say exactly that and keep
 * startup logs clean without weakening TLS verification.
 */
export function normalizePgConnectionString(connectionString: string): string {
  let url: URL;
  try {
    url = new URL(connectionString);
  } catch {
    // Not a URL we understand; let pg report the problem.
    return connectionString;
  }

  const mode = url.searchParams.get("sslmode");
  if (mode === "require" || mode === "prefer" || mode === "verify-ca") {
    url.searchParams.set("sslmode", "verify-full");
  }

  return url.toString();
}
