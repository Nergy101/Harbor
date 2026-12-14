//! Bento card wrapper for Home.
import type { ReactNode } from "react";

export function BentoCard({
  title,
  action,
  children,
  className = "",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`card p-3.5 min-h-[120px] min-w-0 ${className}`}>
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10.5px] uppercase tracking-[0.07em] text-faint font-semibold">
          {title}
        </div>
        {action}
      </div>
      {children}
    </div>
  );
}
