import { formatPkr, type OptionGroup } from "@furnigrid/contracts";

import { swatchColor } from "@/lib/desk-materials";

function Adjustment({ amountMinor }: { amountMinor: number }) {
  if (amountMinor === 0) {
    return <span className="text-xs text-muted">Included</span>;
  }

  const sign = amountMinor > 0 ? "+" : "-";
  return (
    <span className="text-xs font-medium text-ink">
      {sign} {formatPkr(Math.abs(amountMinor))}
    </span>
  );
}

export function OptionGroups({ groups }: { groups: OptionGroup[] }) {
  return (
    <div className="grid gap-5 md:grid-cols-3">
      {groups.map((group) => (
        <section
          key={group.key}
          aria-labelledby={`option-group-${group.key}`}
          className="flex flex-col rounded-2xl border border-line bg-surface p-5"
        >
          <h3 id={`option-group-${group.key}`} className="text-sm font-semibold text-ink">
            {group.label}
            {group.required ? (
              <span className="ml-2 text-[11px] font-normal uppercase tracking-[0.12em] text-muted">
                required
              </span>
            ) : null}
          </h3>

          <ul className="mt-4 space-y-2">
            {group.options.map((option) => {
              const swatch = swatchColor(option.key);
              return (
                <li
                  key={option.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-line/70 bg-canvas/60 px-3 py-2"
                >
                  <span className="flex items-center gap-2 text-sm text-ink">
                    {swatch ? (
                      <span
                        className="size-3.5 rounded-full border border-black/10"
                        style={{ backgroundColor: swatch }}
                        aria-hidden
                      />
                    ) : null}
                    {option.label}
                  </span>
                  <Adjustment amountMinor={option.priceAdjustment.amountMinor} />
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

export function FinishSwatches({ group }: { group: OptionGroup | undefined }) {
  if (!group) return null;

  return (
    <ul className="mt-5 flex flex-wrap gap-2">
      {group.options.map((option) => {
        const swatch = swatchColor(option.key) ?? "#c9c2b6";
        return (
          <li
            key={option.id}
            className="flex items-center gap-2 rounded-full border border-line bg-surface px-3 py-1.5 text-xs text-ink"
          >
            <span
              className="size-3 rounded-full border border-black/10"
              style={{ backgroundColor: swatch }}
              aria-hidden
            />
            {option.label}
            {option.priceAdjustment.amountMinor !== 0 ? (
              <span className="text-muted">+ {formatPkr(option.priceAdjustment.amountMinor)}</span>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}
