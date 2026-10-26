import Link from "next/link";
import type { ReactNode } from "react";
import Icon from "@/components/Icon";

/**
 * The heading every home page section shares: a display-face title, an optional line under it, and
 * its link on the right — set on the title's baseline, so it stays beside the title on phones too.
 */
export default function SectionHeader({
  id,
  title,
  subtitle,
  action,
  children,
}: {
  id?: string;
  title: ReactNode;
  subtitle?: ReactNode;
  /** Usually a <SeeAll>. */
  action?: ReactNode;
  /** Anything that belongs under the title, like the bus board's stop tabs. */
  children?: ReactNode;
}) {
  return (
    <div>
      <div className="flex items-baseline justify-between gap-4">
        <div className="min-w-0">
          <h2 id={id} className="font-display text-[26px] font-semibold leading-[1.1] tracking-[-0.02em] text-balance sm:text-[32px]">
            {title}
          </h2>
          {subtitle && <p className="mt-2 text-[15px] text-body">{subtitle}</p>}
        </div>
        {action && <div className="flex shrink-0 items-center gap-4">{action}</div>}
      </div>
      {/* Full width under the title row, so it isn't squeezed beside the link. */}
      {children}
    </div>
  );
}

export function SeeAll({ href, children, chevron = true }: { href: string; children: ReactNode; chevron?: boolean }) {
  return (
    <Link href={href} className="inline-flex items-center gap-0.5 whitespace-nowrap text-sm font-semibold transition-colors hover:text-scarlet">
      {children}
      {chevron && <Icon name="chevronRight" className="size-4" />}
    </Link>
  );
}
