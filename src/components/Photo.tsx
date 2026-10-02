/* eslint-disable @next/next/no-img-element -- AppFolio CDN images are already sized; no optimizer needed. */
import Icon from "./Icon";

export function Photo({ src, alt, className = "", eager = false }: { src: string; alt: string; className?: string; eager?: boolean }) {
  return (
    <img
      src={src}
      alt={alt}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      className={`h-full w-full object-cover ${className}`}
    />
  );
}

export function NoPhoto({ compact = false }: { compact?: boolean }) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-wash text-muted">
      <Icon name="camera" className={compact ? "size-6" : "size-9"} strokeWidth={1.5} />
      <span className={compact ? "text-xs font-medium" : "text-sm font-medium"}>Photos coming soon</span>
    </div>
  );
}
