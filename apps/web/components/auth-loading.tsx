type AuthLoadingProps = {
  label: string;
  /** Full-viewport gate for dashboard layouts; compact card for /login. */
  fullScreen?: boolean;
};

/**
 * Shared session-loading state. Keeping it identical for the header, guards,
 * and login page avoids content flashes while `/api/v1/me` is in flight.
 */
export function AuthLoading({ label, fullScreen = false }: AuthLoadingProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={
        fullScreen
          ? "grid min-h-dvh place-items-center bg-canvas px-4"
          : "motion-card grid place-items-center rounded-2xl border border-line bg-surface p-10 shadow-sm"
      }
    >
      <div className="flex flex-col items-center gap-4 text-center">
        <span
          aria-hidden
          className="grid size-11 place-items-center rounded-2xl bg-terracotta text-sm font-bold text-white"
        >
          FG
        </span>
        <span
          aria-hidden
          className="size-8 animate-pulse rounded-full border-4 border-line border-t-bronze"
        />
        <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted">{label}</p>
      </div>
    </div>
  );
}
