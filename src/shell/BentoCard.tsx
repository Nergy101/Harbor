//! Bento card wrapper for Home.
import type { ReactNode } from "react";
import { LoaderCircle } from "@/shell/icons";

export function Spinner({ size = 12, className = "" }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={`animate-spin text-accent shrink-0 ${className}`} />;
}

export function BentoCard({
  title,
  titleAside,
  action,
  children,
  className = "",
  loading = false,
}: {
  title: string;
  /** Optional control rendered right next to the title text (left side). */
  titleAside?: ReactNode;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Show a spinner in the card header while its data is being fetched. */
  loading?: boolean;
}) {
  return (
    <div className={`card p-4 sm:p-5 min-h-[150px] min-w-0 flex flex-col ${className}`}>
      <div className="flex items-center justify-between mb-4 pb-3 border-b border-border gap-2">
        <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.07em] text-faint font-semibold min-w-0">
          {title}
          {loading && <Spinner size={12} />}
          {titleAside && <span className="normal-case tracking-normal font-normal">{titleAside}</span>}
        </div>
        {action}
      </div>
      {/* Fills the card so content can pin itself to the bottom (e.g. pagination with mt-auto). */}
      <div className="flex-1 min-h-0 flex flex-col">{children}</div>
    </div>
  );
}
