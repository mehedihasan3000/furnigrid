"use client";

import {
  formatPkr,
  type AdminOption,
  type AdminOptionGroup,
  type AdminProduct,
  type AdminProductListResponse,
} from "@furnigrid/contracts";
import { useCallback, useEffect, useId, useState, type FormEvent } from "react";

import { apiFetch } from "@/lib/api";
import { paisaToRupeeInput, parseRupeesToPaisa } from "@/lib/admin-money";
import { formatAdjustment } from "@/lib/price";

type State =
  | { phase: "loading" }
  | { phase: "error"; message: string }
  | { phase: "ready"; products: AdminProduct[] };

const inputClass =
  "min-h-11 w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink outline-none transition-colors placeholder:text-muted focus:border-terracotta focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";
const labelClass = "block text-xs font-semibold uppercase tracking-[0.12em] text-muted";
const primaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full bg-terracotta px-4 text-xs font-semibold text-white transition-colors hover:bg-terracotta-dark disabled:cursor-not-allowed disabled:opacity-60";
const secondaryButton =
  "inline-flex min-h-11 items-center justify-center rounded-full border border-line bg-surface px-4 text-xs font-semibold text-ink transition-colors hover:border-bronze disabled:cursor-not-allowed disabled:opacity-60";

function statusTone(status: AdminProduct["status"]): string {
  switch (status) {
    case "PUBLISHED":
      return "border-success/50 bg-success/10 text-success";
    case "DRAFT":
      return "border-bronze/60 bg-bronze/10 text-ink";
    case "ARCHIVED":
      return "border-line bg-canvas text-muted";
  }
}

/** Admin catalogue management: create/edit/publish products and tune option pricing. */
export function AdminProducts() {
  const [state, setState] = useState<State>({ phase: "loading" });

  const load = useCallback(async () => {
    setState({ phase: "loading" });
    const result = await apiFetch<AdminProductListResponse>("/api/v1/admin/products");
    if (result.ok) {
      setState({ phase: "ready", products: result.data.data });
      return;
    }
    setState({ phase: "error", message: result.message });
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function addProduct(created: AdminProduct) {
    setState((previous) =>
      previous.phase === "ready"
        ? { phase: "ready", products: [...previous.products, created] }
        : previous,
    );
  }

  function replaceProduct(updated: AdminProduct) {
    setState((previous) =>
      previous.phase === "ready"
        ? {
            phase: "ready",
            products: previous.products.map((product) =>
              product.id === updated.id ? updated : product,
            ),
          }
        : previous,
    );
  }

  return (
    <section aria-labelledby="admin-products-heading" className="space-y-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.22em] text-terracotta-dark">
          Catalogue and pricing
        </p>
        <h2
          id="admin-products-heading"
          className="mt-2 font-display text-3xl font-medium tracking-tight text-ink"
        >
          Products
        </h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">
          Edit base prices (PKR), option adjustments, and publishing state. Every change is
          validated on the server and recorded in the audit log.
        </p>
      </div>

      <CreateProductForm onCreated={addProduct} />

      {state.phase === "loading" ? (
        <p
          role="status"
          className="rounded-2xl border border-line bg-surface p-5 text-sm text-muted"
        >
          Loading the product catalogue...
        </p>
      ) : null}

      {state.phase === "error" ? (
        <div className="rounded-2xl border border-line bg-surface p-5">
          <p role="alert" className="text-sm text-danger">
            {state.message}
          </p>
          <button type="button" onClick={() => void load()} className={`${secondaryButton} mt-3`}>
            Try again
          </button>
        </div>
      ) : null}

      {state.phase === "ready" ? (
        <div className="space-y-4">
          {state.products.map((product) => (
            <ProductEditor key={product.id} product={product} onChanged={replaceProduct} />
          ))}
        </div>
      ) : null}
    </section>
  );
}

function CreateProductForm({ onCreated }: { onCreated: (product: AdminProduct) => void }) {
  const uid = useId();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState("desks");
  const [description, setDescription] = useState("");
  const [basePrice, setBasePrice] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const basePriceMinor = parseRupeesToPaisa(basePrice);
    if (basePriceMinor === null || basePriceMinor < 0) {
      setError("Enter a non-negative base price in PKR (up to 2 paisa decimals).");
      return;
    }

    const trimmedImage = imageUrl.trim();
    setPending(true);
    const result = await apiFetch<AdminProduct>("/api/v1/admin/products", {
      method: "POST",
      body: JSON.stringify({
        name: name.trim(),
        slug: slug.trim(),
        category: category.trim(),
        description: description.trim(),
        basePriceMinor,
        ...(trimmedImage ? { imageUrl: trimmedImage } : {}),
      }),
    });
    setPending(false);

    if (!result.ok) {
      setError(result.message);
      return;
    }

    onCreated(result.data);
    setName("");
    setSlug("");
    setCategory("desks");
    setDescription("");
    setBasePrice("");
    setImageUrl("");
    setNotice(`Created “${result.data.name}” as a draft.`);
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="rounded-2xl border border-dashed border-bronze/50 bg-surface p-5"
    >
      <h3 className="text-sm font-semibold text-ink">New product</h3>
      <p className="mt-1 text-xs text-muted">
        New products start as <span className="font-semibold">DRAFT</span> and get an active
        base-plus-options price rule at version 1.
      </p>

      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div>
          <label htmlFor={`${uid}-name`} className={labelClass}>
            Name
          </label>
          <input
            id={`${uid}-name`}
            required
            minLength={2}
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Executive Sideboard"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-slug`} className={labelClass}>
            Slug
          </label>
          <input
            id={`${uid}-slug`}
            required
            pattern="[a-z0-9]+(-[a-z0-9]+)*"
            value={slug}
            onChange={(event) => setSlug(event.target.value)}
            placeholder="executive-sideboard"
            className={`${inputClass} mt-1 font-mono`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-category`} className={labelClass}>
            Category
          </label>
          <input
            id={`${uid}-category`}
            required
            minLength={2}
            maxLength={60}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            placeholder="desks"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-price`} className={labelClass}>
            Base price (PKR)
          </label>
          <input
            id={`${uid}-price`}
            required
            inputMode="decimal"
            value={basePrice}
            onChange={(event) => setBasePrice(event.target.value)}
            placeholder="120000"
            className={`${inputClass} mt-1 tabular-nums`}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${uid}-description`} className={labelClass}>
            Description
          </label>
          <textarea
            id={`${uid}-description`}
            required
            rows={2}
            maxLength={2000}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="What makes this piece worth configuring?"
            className={`${inputClass} mt-1`}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${uid}-image`} className={labelClass}>
            Image URL (optional)
          </label>
          <input
            id={`${uid}-image`}
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            placeholder="https://i.ibb.co/<id>/<file>.png or /fallback/<name>.svg"
            className={`${inputClass} mt-1`}
          />
          <p className="mt-1 text-[11px] text-muted">
            Only ImgBB direct links or bundled <code className="font-mono">/fallback/*.svg</code>{" "}
            assets are accepted.
          </p>
        </div>
      </div>

      {error ? (
        <p role="alert" className="mt-3 text-sm text-danger">
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 text-sm text-success">
          {notice}
        </p>
      ) : null}

      <div className="mt-4 flex justify-end">
        <button type="submit" disabled={pending} className={primaryButton}>
          {pending ? "Creating..." : "Create draft product"}
        </button>
      </div>
    </form>
  );
}

function ProductEditor({
  product,
  onChanged,
}: {
  product: AdminProduct;
  onChanged: (product: AdminProduct) => void;
}) {
  const uid = useId();
  const [current, setCurrent] = useState(product);
  const [name, setName] = useState(product.name);
  const [category, setCategory] = useState(product.category);
  const [description, setDescription] = useState(product.description);
  const [basePrice, setBasePrice] = useState(paisaToRupeeInput(product.basePrice.amountMinor));
  const [imageUrl, setImageUrl] = useState(product.imageUrl ?? "");
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  function applyProduct(updated: AdminProduct, syncForm: boolean) {
    setCurrent(updated);
    onChanged(updated);
    if (syncForm) {
      setName(updated.name);
      setCategory(updated.category);
      setDescription(updated.description);
      setBasePrice(paisaToRupeeInput(updated.basePrice.amountMinor));
      setImageUrl(updated.imageUrl ?? "");
    }
  }

  async function saveDetails(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);

    const basePriceMinor = parseRupeesToPaisa(basePrice);
    if (basePriceMinor === null || basePriceMinor < 0) {
      setError("Enter a non-negative base price in PKR (up to 2 paisa decimals).");
      return;
    }
    if (name.trim().length < 2 || category.trim().length < 2 || description.trim().length === 0) {
      setError("Name, category, and description are required.");
      return;
    }

    const trimmedImage = imageUrl.trim();
    setPending("save");
    const result = await apiFetch<AdminProduct>(`/api/v1/admin/products/${current.id}`, {
      method: "PATCH",
      body: JSON.stringify({
        name: name.trim(),
        category: category.trim(),
        description: description.trim(),
        basePriceMinor,
        ...(trimmedImage ? { imageUrl: trimmedImage } : {}),
      }),
    });
    setPending(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    applyProduct(result.data, true);
    setNotice(
      `Saved. Current base price: ${formatPkr(result.data.basePrice.amountMinor)} · schema v${result.data.schemaVersion}.`,
    );
  }

  async function moveStatus(action: "publish" | "unpublish" | "archive") {
    setError(null);
    setNotice(null);
    setPending(action);

    let result;
    if (action === "publish") {
      result = await apiFetch<AdminProduct>(`/api/v1/admin/products/${current.id}/publish`, {
        method: "POST",
      });
    } else {
      result = await apiFetch<AdminProduct>(`/api/v1/admin/products/${current.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: action === "unpublish" ? "DRAFT" : "ARCHIVED" }),
      });
    }
    setPending(null);

    if (!result.ok) {
      setError(result.message);
      return;
    }
    applyProduct(result.data, true);
    setNotice(
      action === "publish"
        ? "Published to the public catalogue."
        : action === "unpublish"
          ? "Unpublished: the product is now a draft and hidden from customers."
          : "Archived: the product is hidden from customers but kept for records.",
    );
  }

  const groups = current.optionGroups;

  return (
    <article className="rounded-2xl border border-line bg-surface p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-semibold tracking-tight text-ink">{current.name}</h3>
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] ${statusTone(current.status)}`}
            >
              {current.status}
            </span>
          </div>
          <p className="mt-1 font-mono text-xs text-muted">
            /{current.slug} · {formatPkr(current.basePrice.amountMinor)} base
          </p>
        </div>
        <div className="flex items-center gap-3">
          {current.imageUrl ? (
            <img
              src={current.imageUrl}
              alt={current.name}
              className="h-14 w-20 rounded-lg border border-line object-cover"
            />
          ) : (
            <span className="grid h-14 w-20 place-items-center rounded-lg border border-dashed border-line text-[10px] text-muted">
              No image
            </span>
          )}
        </div>
      </div>

      <form
        onSubmit={(event) => void saveDetails(event)}
        className="mt-4 grid gap-3 sm:grid-cols-2"
      >
        <div>
          <label htmlFor={`${uid}-name`} className={labelClass}>
            Name
          </label>
          <input
            id={`${uid}-name`}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-category`} className={labelClass}>
            Category
          </label>
          <input
            id={`${uid}-category`}
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-price`} className={labelClass}>
            Base price (PKR)
          </label>
          <input
            id={`${uid}-price`}
            inputMode="decimal"
            value={basePrice}
            onChange={(event) => setBasePrice(event.target.value)}
            className={`${inputClass} mt-1 tabular-nums`}
          />
          <p className="mt-1 text-[11px] text-muted">
            Stored as integer paisa and priced in PKR only.
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-image`} className={labelClass}>
            Image URL
          </label>
          <input
            id={`${uid}-image`}
            value={imageUrl}
            onChange={(event) => setImageUrl(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>
        <div className="sm:col-span-2">
          <label htmlFor={`${uid}-description`} className={labelClass}>
            Description
          </label>
          <textarea
            id={`${uid}-description`}
            rows={2}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
          <button type="submit" disabled={pending !== null} className={primaryButton}>
            {pending === "save" ? "Saving..." : "Save details and price"}
          </button>
          {current.status !== "PUBLISHED" ? (
            <button
              type="button"
              disabled={pending !== null}
              onClick={() => void moveStatus("publish")}
              className={secondaryButton}
            >
              {pending === "publish" ? "Publishing..." : "Publish"}
            </button>
          ) : (
            <button
              type="button"
              disabled={pending !== null}
              onClick={() => void moveStatus("unpublish")}
              className={secondaryButton}
            >
              {pending === "unpublish" ? "Unpublishing..." : "Unpublish"}
            </button>
          )}
          {current.status !== "ARCHIVED" ? (
            <button
              type="button"
              disabled={pending !== null}
              onClick={() => void moveStatus("archive")}
              className={secondaryButton}
            >
              {pending === "archive" ? "Archiving..." : "Archive"}
            </button>
          ) : null}
        </div>
      </form>

      {error ? (
        <p
          role="alert"
          className="mt-3 rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger"
        >
          {error}
        </p>
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 text-sm text-success">
          {notice}
        </p>
      ) : null}

      <OptionGroupsEditor
        product={current}
        onProductChange={(updated) => applyProduct(updated, false)}
      />

      {groups.length === 0 ? (
        <p className="mt-4 text-xs text-muted">
          No option groups yet. Image-only products can be published without one; add a group and
          options to make this product configurable.
        </p>
      ) : null}
    </article>
  );
}

function OptionGroupsEditor({
  product,
  onProductChange,
}: {
  product: AdminProduct;
  onProductChange: (product: AdminProduct) => void;
}) {
  const uid = useId();
  const [groupKey, setGroupKey] = useState("");
  const [groupLabel, setGroupLabel] = useState("");
  const [groupRequired, setGroupRequired] = useState(true);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function addGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const key = groupKey.trim();
    const label = groupLabel.trim();
    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      setError("Group keys use lowercase letters, numbers, and underscores.");
      return;
    }
    if (label.length === 0) {
      setError("Enter a label for the group.");
      return;
    }

    setPending(true);
    const result = await apiFetch<AdminOptionGroup>(
      `/api/v1/admin/products/${product.id}/option-groups`,
      {
        method: "POST",
        body: JSON.stringify({ key, label, required: groupRequired }),
      },
    );
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    onProductChange({ ...product, optionGroups: [...product.optionGroups, result.data] });
    setGroupKey("");
    setGroupLabel("");
    setGroupRequired(true);
  }

  return (
    <div className="mt-6 border-t border-line pt-5">
      <h4 className="text-[11px] font-semibold uppercase tracking-[0.18em] text-muted">
        Option groups and price adjustments
      </h4>

      <div className="mt-3 space-y-3">
        {product.optionGroups.map((group) => (
          <GroupCard
            key={group.id}
            group={group}
            onGroupChange={(updated) =>
              onProductChange({
                ...product,
                optionGroups: product.optionGroups.map((entry) =>
                  entry.id === updated.id ? updated : entry,
                ),
              })
            }
            onOptionCreated={(groupId, created) =>
              onProductChange({
                ...product,
                optionGroups: product.optionGroups.map((entry) =>
                  entry.id === groupId ? { ...entry, options: [...entry.options, created] } : entry,
                ),
              })
            }
            onOptionChanged={(groupId, updated) =>
              onProductChange({
                ...product,
                optionGroups: product.optionGroups.map((entry) =>
                  entry.id === groupId
                    ? {
                        ...entry,
                        options: entry.options.map((option) =>
                          option.id === updated.id ? updated : option,
                        ),
                      }
                    : entry,
                ),
              })
            }
          />
        ))}
      </div>

      <form
        onSubmit={(event) => void addGroup(event)}
        className="mt-4 rounded-xl border border-dashed border-line p-3"
      >
        <div className="grid gap-2 sm:grid-cols-[1fr_1.4fr_auto_auto] sm:items-end">
          <div>
            <label htmlFor={`${uid}-key`} className={labelClass}>
              Group key
            </label>
            <input
              id={`${uid}-key`}
              value={groupKey}
              onChange={(event) => setGroupKey(event.target.value)}
              placeholder="finish"
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-label`} className={labelClass}>
              Group label
            </label>
            <input
              id={`${uid}-label`}
              value={groupLabel}
              onChange={(event) => setGroupLabel(event.target.value)}
              placeholder="Wood finish"
              className={`${inputClass} mt-1`}
            />
          </div>
          <label className="flex min-h-11 items-center gap-2 text-xs text-muted">
            <input
              type="checkbox"
              checked={groupRequired}
              onChange={(event) => setGroupRequired(event.target.checked)}
              className="size-4 accent-terracotta"
            />
            Required
          </label>
          <button type="submit" disabled={pending} className={secondaryButton}>
            {pending ? "Adding..." : "Add group"}
          </button>
        </div>
        {error ? (
          <p role="alert" className="mt-2 text-xs text-danger">
            {error}
          </p>
        ) : null}
      </form>
    </div>
  );
}

type OptionSaveResult = { ok: true; option: AdminOption } | { ok: false; message: string };

function GroupCard({
  group,
  onGroupChange,
  onOptionCreated,
  onOptionChanged,
}: {
  group: AdminOptionGroup;
  onGroupChange: (group: AdminOptionGroup) => void;
  onOptionCreated: (groupId: string, option: AdminOption) => void;
  onOptionChanged: (groupId: string, option: AdminOption) => void;
}) {
  const uid = useId();
  const [label, setLabel] = useState(group.label);
  const [required, setRequired] = useState(group.required);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [optionKey, setOptionKey] = useState("");
  const [optionLabel, setOptionLabel] = useState("");
  const [optionAdjustment, setOptionAdjustment] = useState("");
  const [optionPending, setOptionPending] = useState(false);
  const [optionError, setOptionError] = useState<string | null>(null);

  async function saveGroup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    if (label.trim().length === 0) {
      setError("Enter a label for the group.");
      return;
    }
    setPending(true);
    const result = await apiFetch<AdminOptionGroup>(`/api/v1/admin/option-groups/${group.id}`, {
      method: "PATCH",
      body: JSON.stringify({ label: label.trim(), required }),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setLabel(result.data.label);
    setRequired(result.data.required);
    onGroupChange(result.data);
    setNotice("Group saved.");
  }

  async function addOption(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setOptionError(null);
    const key = optionKey.trim();
    const optionLabelValue = optionLabel.trim();
    if (!/^[a-z][a-z0-9_]*$/.test(key)) {
      setOptionError("Option keys use lowercase letters, numbers, and underscores.");
      return;
    }
    if (optionLabelValue.length === 0) {
      setOptionError("Enter a label for the option.");
      return;
    }
    const priceAdjustmentMinor = parseRupeesToPaisa(optionAdjustment || "0");
    if (priceAdjustmentMinor === null) {
      setOptionError("Enter a PKR adjustment (whole rupees or up to 2 decimals; may be negative).");
      return;
    }

    setOptionPending(true);
    const result = await apiFetch<AdminOption>(`/api/v1/admin/option-groups/${group.id}/options`, {
      method: "POST",
      body: JSON.stringify({ key, label: optionLabelValue, priceAdjustmentMinor }),
    });
    setOptionPending(false);
    if (!result.ok) {
      setOptionError(result.message);
      return;
    }
    onOptionCreated(group.id, result.data);
    setOptionKey("");
    setOptionLabel("");
    setOptionAdjustment("");
  }

  async function saveOption(
    option: AdminOption,
    patch: {
      label: string;
      priceAdjustmentMinor: number;
      active: boolean;
    },
  ): Promise<OptionSaveResult> {
    const result = await apiFetch<AdminOption>(`/api/v1/admin/options/${option.id}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    });
    if (!result.ok) return { ok: false, message: result.message };
    onOptionChanged(group.id, result.data);
    return { ok: true, option: result.data };
  }

  return (
    <div className="rounded-xl border border-line bg-canvas/60 p-3">
      <form
        onSubmit={(event) => void saveGroup(event)}
        className="grid gap-2 sm:grid-cols-[1.4fr_auto_auto] sm:items-end"
      >
        <div>
          <label htmlFor={`${uid}-label`} className={labelClass}>
            Group{" "}
            <span className="font-mono normal-case tracking-normal text-muted">({group.key})</span>
          </label>
          <input
            id={`${uid}-label`}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>
        <label className="flex min-h-11 items-center gap-2 text-xs text-muted">
          <input
            type="checkbox"
            checked={required}
            onChange={(event) => setRequired(event.target.checked)}
            className="size-4 accent-terracotta"
          />
          Required
        </label>
        <button type="submit" disabled={pending} className={secondaryButton}>
          {pending ? "Saving..." : "Save group"}
        </button>
      </form>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : null}
      {notice ? <p className="mt-2 text-xs text-success">{notice}</p> : null}

      <ul className="mt-3 space-y-2">
        {group.options.map((option) => (
          <li key={option.id}>
            <OptionRow option={option} onSave={(patch) => saveOption(option, patch)} />
          </li>
        ))}
        {group.options.length === 0 ? (
          <li className="text-xs text-muted">No options yet in this group.</li>
        ) : null}
      </ul>

      <form onSubmit={(event) => void addOption(event)} className="mt-3 border-t border-line pt-3">
        <div className="grid gap-2 sm:grid-cols-[0.9fr_1.2fr_1fr_auto] sm:items-end">
          <div>
            <label htmlFor={`${uid}-option-key`} className={labelClass}>
              Option key
            </label>
            <input
              id={`${uid}-option-key`}
              value={optionKey}
              onChange={(event) => setOptionKey(event.target.value)}
              placeholder="walnut"
              className={`${inputClass} mt-1 font-mono`}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-option-label`} className={labelClass}>
              Option label
            </label>
            <input
              id={`${uid}-option-label`}
              value={optionLabel}
              onChange={(event) => setOptionLabel(event.target.value)}
              placeholder="Walnut"
              className={`${inputClass} mt-1`}
            />
          </div>
          <div>
            <label htmlFor={`${uid}-option-adjustment`} className={labelClass}>
              Adjustment (PKR)
            </label>
            <input
              id={`${uid}-option-adjustment`}
              inputMode="decimal"
              value={optionAdjustment}
              onChange={(event) => setOptionAdjustment(event.target.value)}
              placeholder="18000"
              className={`${inputClass} mt-1 tabular-nums`}
            />
          </div>
          <button type="submit" disabled={optionPending} className={secondaryButton}>
            {optionPending ? "Adding..." : "Add option"}
          </button>
        </div>
        {optionError ? (
          <p role="alert" className="mt-2 text-xs text-danger">
            {optionError}
          </p>
        ) : null}
      </form>
    </div>
  );
}

function OptionRow({
  option,
  onSave,
}: {
  option: AdminOption;
  onSave: (patch: {
    label: string;
    priceAdjustmentMinor: number;
    active: boolean;
  }) => Promise<OptionSaveResult>;
}) {
  const uid = useId();
  const [label, setLabel] = useState(option.label);
  const [adjustment, setAdjustment] = useState(
    paisaToRupeeInput(option.priceAdjustment.amountMinor),
  );
  const [active, setActive] = useState(option.active);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setSaved(false);
    const priceAdjustmentMinor = parseRupeesToPaisa(adjustment || "0");
    if (priceAdjustmentMinor === null) {
      setError("Enter a PKR adjustment (whole rupees or up to 2 decimals; may be negative).");
      return;
    }
    if (label.trim().length === 0) {
      setError("Enter a label for the option.");
      return;
    }
    setPending(true);
    const result = await onSave({ label: label.trim(), priceAdjustmentMinor, active });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    setLabel(result.option.label);
    setAdjustment(paisaToRupeeInput(result.option.priceAdjustment.amountMinor));
    setActive(result.option.active);
    setSaved(true);
  }

  return (
    <form
      onSubmit={(event) => void save(event)}
      className="rounded-lg border border-line bg-surface p-2.5"
    >
      <div className="grid gap-2 sm:grid-cols-[0.8fr_1.2fr_1fr_auto_auto] sm:items-end">
        <div className="pb-2">
          <p className="font-mono text-xs text-ink">{option.key}</p>
          <p className="text-[11px] text-muted">
            {option.active
              ? formatAdjustment(option.priceAdjustment.amountMinor) || "No adjustment"
              : "Inactive"}
          </p>
        </div>
        <div>
          <label htmlFor={`${uid}-label`} className={labelClass}>
            Label
          </label>
          <input
            id={`${uid}-label`}
            value={label}
            onChange={(event) => setLabel(event.target.value)}
            className={`${inputClass} mt-1`}
          />
        </div>
        <div>
          <label htmlFor={`${uid}-adjustment`} className={labelClass}>
            Adjustment (PKR)
          </label>
          <input
            id={`${uid}-adjustment`}
            inputMode="decimal"
            value={adjustment}
            onChange={(event) => setAdjustment(event.target.value)}
            className={`${inputClass} mt-1 tabular-nums`}
          />
        </div>
        <label className="flex min-h-11 items-center gap-1.5 text-xs text-muted">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
            className="size-4 accent-terracotta"
          />
          Active
        </label>
        <button type="submit" disabled={pending} className={secondaryButton}>
          {pending ? "Saving..." : "Save option"}
        </button>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-xs text-danger">
          {error}
        </p>
      ) : null}
      {saved ? <p className="mt-2 text-xs text-success">Option saved.</p> : null}
    </form>
  );
}
