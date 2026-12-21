"use client";

import { signUpInputSchema } from "@furnigrid/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth-context";

export function RegisterForm() {
  const router = useRouter();
  const { refresh } = useAuth();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const parsed = signUpInputSchema.safeParse({ name, email, password });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check your details.");
      return;
    }

    setPending(true);
    const result = await apiFetch<{ user: { email: string } }>("/api/v1/auth/sign-up/email", {
      method: "POST",
      body: JSON.stringify(parsed.data),
    });
    setPending(false);

    if (!result.ok) {
      setError(
        result.status === 422
          ? "An account with this email already exists. Sign in instead."
          : result.status === 429
            ? "Too many attempts. Try again in a few minutes."
            : result.message,
      );
      return;
    }

    const signedIn = await refresh();
    if (!signedIn) {
      window.location.assign("/account");
      return;
    }
    router.replace("/account");
    router.refresh();
  }

  return (
    <div className="motion-card rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <h1 className="font-display text-3xl font-medium tracking-tight text-ink">Create account</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        Save designs and request quotes under your own studio account. Staff accounts are
        provisioned separately.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="name" className="block text-sm font-medium text-ink">
            Name
          </label>
          <input
            id="name"
            name="name"
            type="text"
            autoComplete="name"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "register-error" : undefined}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
        </div>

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
            aria-describedby={error ? "register-error" : undefined}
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
            autoComplete="new-password"
            required
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? "register-error" : undefined}
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 min-h-11 w-full rounded-lg border border-line bg-canvas px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus"
          />
          <p className="mt-1.5 text-xs text-muted">Use at least 8 characters.</p>
        </div>

        {error ? (
          <p
            id="register-error"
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
          {pending ? "Creating account..." : "Create account"}
        </button>
      </form>

      <div className="mt-6 border-t border-line pt-5">
        <p className="text-sm text-muted">
          Already have an account?{" "}
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center font-semibold text-terracotta-dark underline-offset-4 hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
