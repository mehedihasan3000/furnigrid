"use client";

import { signInInputSchema } from "@furnigrid/contracts";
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
            ? "Too many attempts. Wait a minute and try again."
            : result.message,
      );
      return;
    }

    router.replace("/account");
    router.refresh();
  }

  return (
    <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
      <h1 className="text-2xl font-semibold tracking-tight text-brand-900">Sign in</h1>
      <p className="mt-2 text-sm leading-relaxed text-stone-600">
        Sessions are issued by the Express API and stored in an HttpOnly cookie on this origin.
      </p>

      <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
        <div>
          <label htmlFor="email" className="block text-sm font-medium text-stone-700">
            Email
          </label>
          <input
            id="email"
            name="email"
            type="email"
            autoComplete="email"
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        <div>
          <label htmlFor="password" className="block text-sm font-medium text-stone-700">
            Password
          </label>
          <input
            id="password"
            name="password"
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            className="mt-1.5 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
          />
        </div>

        {error ? (
          <p
            role="alert"
            className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-700"
          >
            {error}
          </p>
        ) : null}

        <button
          type="submit"
          disabled={pending}
          className="w-full rounded-lg bg-brand-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-brand-900 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? "Signing in…" : "Sign in"}
        </button>
      </form>

      <div className="mt-6 border-t border-stone-100 pt-5">
        <p className="text-xs font-medium uppercase tracking-wide text-stone-500">
          Seeded accounts
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {seeded.map((account) => (
            <button
              key={account.email}
              type="button"
              onClick={() => setEmail(account.email)}
              className="rounded-full border border-stone-300 px-3 py-1 text-xs text-stone-600 transition-colors hover:border-brand-600 hover:text-brand-700"
            >
              {account.label}: {account.email}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-stone-500">
          Passwords come from <code className="font-mono">SEED_DEMO_PASSWORD</code> and{" "}
          <code className="font-mono">SEED_ADMIN_PASSWORD</code> in{" "}
          <code className="font-mono">.env.local</code>. They are never stored in the repository or
          rendered here.
        </p>
      </div>
    </div>
  );
}
