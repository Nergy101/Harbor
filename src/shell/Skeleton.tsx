//! Loading skeleton blocks — used in place of spinners while lists load.
export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`rounded bg-panel2 animate-pulse ${className}`} />;
}

/** A row skeleton: avatar dot + text line, like list rows. */
export function SkeletonRow({ wide = false }: { wide?: boolean }) {
  return (
    <div className="flex items-center gap-2 px-0.5 py-1">
      <Skeleton className="w-3.5 h-3.5 rounded-full shrink-0" />
      <Skeleton className={`h-2.5 rounded ${wide ? "w-2/3" : "w-40"}`} />
    </div>
  );
}

/** A stack of `n` row skeletons inside a list. */
export function SkeletonList({ n = 3 }: { n?: number }) {
  return (
    <ul className="space-y-1.5">
      {Array.from({ length: n }).map((_, i) => (
        <li key={i}>
          <SkeletonRow wide={i % 2 === 0} />
        </li>
      ))}
    </ul>
  );
}
