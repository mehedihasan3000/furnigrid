"use client";

import { signInInputSchema } from "@furnigrid/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "@/lib/api";

const seeded = [
  { label: "Customer", email: "demo@furnigrid.pk" },
  { label: "Admin", email: "admin@furnigrid.pk" },
];

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = signInInputSchema.safeParse({ email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setPending(true);
    const result = await apiFetch<{ user: { email: string } }>("/api/v1/auth/sign-in/email", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });
    setPending(false);

    if (!result.ok) {
      setError(
        result.status === 401
          ? "Email or password is incorrect."
          : result.status === 429
            ? "Too many attempts. Try again in a few minutes."
            : result.message,
      );
      return;
    }

    router.replace("/account");
    router.refresh();
  }

  return (
    <div className="motion-card rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <h1 className="font-display text-3xl font-medium tracking-tight text-ink">Sign in</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Sessions are issued by the Express API and stored in an HttpOnly cookie on this origin.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-ink">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-ink">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "login-error" : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>

        {error ? (
          <p
            id="login-error"
            role="alert"
            className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-lg bg-terracotta px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Signing in..." : "Sign in"}
        </button>
      </form>

      <p className="mt-5 text-sm text-muted">
        New to FurniGrid?{" "}
        <Link
          href="/register"
          className="inline-flex min-h-11 items-center font-semibold text-terracotta-dark underline-offset-4 hover:underline"
        >
          Create an account
        </Link>
      </p>

      <div className="mt-6 border-t border-line pt-5">
        <p className="text-xs font-medium uppercase tracking-wide text-muted">Seeded accounts</p>
        <div className="mt-3 flex flex-wrap gap-2">
          {seeded.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => setEmail(account.email)}
              className="inline-flex min-h-11 items-center rounded-full border border-line bg-canvas px-3 text-xs text-muted transition-colors hover:border-bronze hover:text-ink"
            >
              {account.label}: {account.email}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Passwords come from <code className="font-mono">SEED_DEMO_PASSWORD</code> and{" "}
          <code className="font-mono">SEED_ADMIN_PASSWORD</code> in{" "}
          <code className="font-mono">.env.local</code>. They are never stored in the repository or
          rendered here.
        </p>
      </div>
    </div>
  );
}
