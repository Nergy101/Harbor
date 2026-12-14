//! Bento card wrapper for Home.
import type { ReactNode } from "react";
import { LoaderCircle } from "lucide-react";

export function Spinner({ size = 12, className = "" }: { size?: number; className?: string }) {
  return <LoaderCircle size={size} className={`animate-spin text-accent shrink-0 ${className}`} />;
}

export function BentoCard({
  title,
  action,
  children,
  className = "",
  loading = false,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Show a spinner in the card header while its data is being fetched. */
  loading?: boolean;
}) {
  return (
    <div className={`card p-4 sm:p-5 min-h-[150px] min-w-0 ${className}`}>
      <div className="flex items-center justify-between mb-3">
        <div className="flex items-center gap-2 text-[13px] uppercase tracking-[0.07em] text-faint font-semibold">
          {title}
          {loading && <Spinner size={12} />}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
