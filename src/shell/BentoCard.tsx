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
    <div className={`card p-3.5 min-h-[120px] min-w-0 ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5 text-[10.5px] uppercase tracking-[0.07em] text-faint font-semibold">
          {title}
          {loading && <Spinner size={10} />}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
