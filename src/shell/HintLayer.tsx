//! Styled popover hints. Upgrades every native `title` tooltip in the app: on hover/focus the
//! title is moved to `data-hint` (so the OS tooltip doesn't also appear) and shown in a themed popover.
import { useEffect, useRef, useState } from "react";

const SHOW_DELAY_MS = 350;
const GAP_PX = 8;

type Hint = { text: string; x: number; y: number; below: boolean };

function hintTarget(node: EventTarget | null): HTMLElement | null {
  if (!(node instanceof Element)) return null;
  const el = node.closest<HTMLElement>("[title], [data-hint]");
  if (!el) return null;
  const title = el.getAttribute("title");
  if (title) {
    el.setAttribute("data-hint", title);
    el.removeAttribute("title");
  }
  return el.getAttribute("data-hint") ? el : null;
}

function placeHint(el: HTMLElement): Hint {
  const r = el.getBoundingClientRect();
  const below = r.top < 56;
  return {
    text: el.getAttribute("data-hint") ?? "",
    x: Math.min(Math.max(r.left + r.width / 2, 120), window.innerWidth - 120),
    y: below ? r.bottom + GAP_PX : r.top - GAP_PX,
    below,
  };
}

/** One line is plain text; several lines render the first as a title and the rest as details. */
function HintText({ text }: { text: string }) {
  const [title, ...details] = text.split("\n");
  if (details.length === 0) return <>{title}</>;
  return (
    <>
      <div className="font-semibold text-text mb-0.5">{title}</div>
      {details.map((line, i) => (
        <div key={i} className="text-muted break-words">
          {line}
        </div>
      ))}
    </>
  );
}

export function HintLayer() {
  const [hint, setHint] = useState<Hint | null>(null);
  const timer = useRef<number>();

  useEffect(() => {
    const hide = () => {
      window.clearTimeout(timer.current);
      setHint(null);
    };
    const show = (e: Event) => {
      const el = hintTarget(e.target);
      hide();
      if (el) timer.current = window.setTimeout(() => setHint(placeHint(el)), SHOW_DELAY_MS);
    };
    document.addEventListener("mouseover", show);
    document.addEventListener("focusin", show);
    document.addEventListener("mouseout", hide);
    document.addEventListener("mousedown", hide);
    document.addEventListener("keydown", hide);
    document.addEventListener("scroll", hide, true);
    return () => {
      hide();
      document.removeEventListener("mouseover", show);
      document.removeEventListener("focusin", show);
      document.removeEventListener("mouseout", hide);
      document.removeEventListener("mousedown", hide);
      document.removeEventListener("keydown", hide);
      document.removeEventListener("scroll", hide, true);
    };
  }, []);

  if (!hint) return null;
  return (
    <div
      role="tooltip"
      className="hint-popover"
      style={{
        left: hint.x,
        top: hint.y,
        transform: hint.below ? "translateX(-50%)" : "translate(-50%, -100%)",
      }}
    >
      <HintText text={hint.text} />
    </div>
  );
}
