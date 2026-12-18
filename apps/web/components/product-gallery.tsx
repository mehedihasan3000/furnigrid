import type { ProductDetail } from "@furnigrid/contracts";

export function ProductGallery({ product }: { product: ProductDetail }) {
  const images = product.images.length > 0 ? product.images : [];
  const [primary, ...rest] = images;

  return (
    <div>
      <figure className="motion-card group overflow-hidden rounded-[28px] border border-line bg-surface shadow-[0_1px_2px_rgba(28,26,23,0.05),0_24px_60px_rgba(28,26,23,0.08)]">
        {primary ? (
          <div className="overflow-hidden">
            <img
              src={primary.url}
              alt={primary.alt}
              width={1600}
              height={1200}
              loading="eager"
              fetchPriority="high"
              decoding="async"
              className="aspect-[4/3] w-full bg-canvas object-cover transition-transform duration-500 group-hover:scale-[1.02] motion-reduce:transform-none"
            />
          </div>
        ) : (
          <div className="flex aspect-[4/3] w-full items-center justify-center bg-canvas px-6 text-center text-sm text-muted">
            No image published for this piece yet.
          </div>
        )}
        <figcaption className="border-t border-line px-5 py-3 text-xs text-muted">
          Seeded product image.{" "}
          {product.model
            ? "The 3D model behind it is in the studio."
            : "This piece is image-only in the demo."}
        </figcaption>
      </figure>

      {rest.length > 0 ? (
        <ul className="mt-4 grid grid-cols-3 gap-3">
          {rest.map((image) => (
            <li
              key={image.url}
              className="overflow-hidden rounded-xl border border-line bg-surface"
            >
              <img
                src={image.url}
                alt={image.alt}
                loading="lazy"
                decoding="async"
                width={1600}
                height={1200}
                className="aspect-[4/3] w-full object-cover"
              />
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
