import Link from "next/link";

const explore = [
  { href: "/collections", label: "Collections" },
  { href: "/#how-it-works", label: "How it works" },
] as const;

const account = [
  { href: "/login", label: "Sign in" },
  { href: "/account", label: "Your account" },
  { href: "/admin", label: "Staff area" },
] as const;

const facts = [
  "Free to explore",
  "No payment required",
  "Estimates in PKR, whole rupees",
  "Seeded demo content",
] as const;

export function SiteFooter() {
  return (
    <footer className="mt-24 bg-ink text-stone-300">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:grid-cols-2 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr_1.1fr]">
        <div>
          <p className="font-display text-xl font-semibold text-canvas">FurniGrid</p>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-stone-400">
            A Pakistan-first furniture studio demo. Configure a piece, read an exact PKR estimate,
            and ask for a quote - without a cart or a checkout.
          </p>
          <p className="mt-4 text-xs uppercase tracking-[0.18em] text-stone-400">
            Evaluation build
          </p>
        </div>

        <nav aria-label="Explore">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">
            Explore
          </h2>
          <ul className="mt-2 text-sm">
            {explore.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center transition-colors hover:text-canvas"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <nav aria-label="Account">
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">
            Account
          </h2>
          <ul className="mt-2 text-sm">
            {account.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="inline-flex min-h-11 items-center transition-colors hover:text-canvas"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div>
          <h2 className="text-xs font-semibold uppercase tracking-[0.18em] text-stone-400">
            Good to know
          </h2>
          <ul className="mt-4 space-y-2.5 text-sm text-stone-400">
            {facts.map((fact) => (
              <li key={fact}>{fact}</li>
            ))}
          </ul>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-4 py-5 text-xs text-stone-400 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>
            &ldquo;Executive Desk&rdquo; by Zsky, licensed CC-BY 3.0, via Poly Pizza. Modified:
            deduplicated and pruned.
          </p>
          <p>&copy; 2026 FurniGrid &middot; PKR only</p>
        </div>
      </div>
    </footer>
  );
}
