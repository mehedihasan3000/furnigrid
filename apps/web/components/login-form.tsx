"use client";

import { signInInputSchema, type DemoSignInInput } from "@furnigrid/contracts";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { AuthLoading } from "@/components/auth-loading";
import { apiFetch } from "@/lib/api";
import { resolveAuthDestination } from "@/lib/auth-routes";
import { useAuth } from "@/lib/auth-context";

const demoAccounts = [
  {
    key: "customer",
    label: "Continue as customer",
    email: "demo@furnigrid.pk",
  },
  {
    key: "admin",
    label: "Continue as admin",
    email: "admin@furnigrid.pk",
  },
] as const satisfies ReadonlyArray<{
  key: DemoSignInInput["account"];
  label: string;
  email: string;
}>;

type LoginFormProps = {
  /** Internal path the visitor originally tried to open, from `?next=`. */
  next?: string | null;
};

export function LoginForm({ next = null }: LoginFormProps) {
  const router = useRouter();
  const { status, user, refresh } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [demoPending, setDemoPending] = useState<DemoSignInInput["account"] | null>(null);

  // An already signed-in visitor never sees the form again: send them to the
  // route they asked for (when allowed) or to their role's dashboard.
  useEffect(() => {
    if (status === "authenticated") {
      router.replace(resolveAuthDestination(next, user));
    }
  }, [status, user, next, router]);

  async function completeSignIn() {
    // Re-read /me so the header and guards switch to the signed-in state with
    // the fresh role before navigation.
    const signedIn = await refresh();
    setPending(false);
    setDemoPending(null);
    const destination = resolveAuthDestination(next, signedIn);
    if (!signedIn) {
      // /me failed right after sign-in; reload so the provider picks up the cookie.
      window.location.assign(destination);
      return;
    }
    router.replace(destination);
    router.refresh();
  }

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending || demoPending) return;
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

    if (!result.ok) {
      setPending(false);
      setError(
        result.status === 401
          ? "Email or password is incorrect."
          : result.status === 429
            ? "Too many attempts. Try again in a few minutes."
            : result.message,
      );
      return;
    }

    await completeSignIn();
  }

  async function handleDemoLogin(account: (typeof demoAccounts)[number]) {
    if (pending || demoPending) return;
    setError(null);
    // Show the chosen demo account in both fields while the server-side
    // sign-in runs. The masked placeholder is never submitted as a password.
    setEmail(account.email);
    setPassword("demo-account-access");
    setDemoPending(account.key);

    const result = await apiFetch("/api/v1/auth/demo-login", {
      method: "POST",
      body: JSON.stringify({ account: account.key }),
    });

    if (!result.ok) {
      setDemoPending(null);
      setPassword("");
      setError(
        result.status === 429
          ? "Too many attempts. Try again in a few minutes."
          : result.status === 503
            ? "Demo sign-in is unavailable right now. Please sign in with your email and password."
            : "Demo sign-in could not be completed. Please try again.",
      );
      return;
    }

    await completeSignIn();
  }

  if (status === "loading" || status === "authenticated") {
    return (
      <AuthLoading
        label={
          status === "loading" ? "Checking your account..." : "Taking you to your dashboard..."
        }
      />
    );
  }

  const busy = pending || demoPending !== null;

  return (
    <div className="motion-card rounded-2xl border border-line bg-surface p-6 shadow-sm sm:p-8">
      <h1 className="font-display text-3xl font-medium tracking-tight text-ink">Sign in</h1>
      <p className="mt-2 text-sm leading-relaxed text-muted">
        {next
          ? "Sign in to continue where you left off."
          : "Welcome back. Sign in to save your designs, track quote requests, and manage your projects."}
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
          disabled={busy}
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

      <section className="mt-6 border-t border-line pt-5" aria-labelledby="demo-accounts-heading">
        <h2 id="demo-accounts-heading" className="text-sm font-semibold text-ink">
          Try a demo account
        </h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">
          Explore FurniGrid with a ready-made customer or admin account - one click, no password
          needed.
        </p>
        <div className="mt-3 grid gap-2 sm:grid-cols-2">
          {demoAccounts.map((account) => (
            <button
              key={account.key}
              type="button"
              disabled={busy}
              onClick={() => void handleDemoLogin(account)}
              className="flex min-h-11 flex-col items-start rounded-xl border border-line bg-canvas px-4 py-3 text-left transition-colors hover:border-bronze disabled:cursor-not-allowed disabled:opacity-60"
            >
              <span className="text-sm font-semibold text-ink">
                {demoPending === account.key ? "Signing in..." : account.label}
              </span>
              <span className="text-xs text-muted">{account.email}</span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
