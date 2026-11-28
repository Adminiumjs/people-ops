/**
 * The desk's small parts: a figure in mono, a run of Latin kept whole inside a
 * right-to-left page, a person's tile, the skeleton, an error tied to a field,
 * the sheet's frame, and the one icon lookup screens use.
 */
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  CalendarCheck,
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  CalendarX,
  Check,
  CheckCheck,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleCheck,
  Clock4,
  CloudOff,
  Eye,
  EyeOff,
  LayoutGrid,
  MapPin,
  FileHeart,
  FileText,
  FolderOpen,
  House,
  Info,
  Link2Off,
  List,
  ListChecks,
  Lock,
  LogOut,
  Mail,
  Network,
  Pencil,
  Search,
  Send,
  Shield,
  Square,
  SquareCheck,
  Sun,
  TentTree,
  Thermometer,
  UserCheck,
  UserRound,
  Users,
  X,
  ArrowUpToLine,
  Ban,
  CalendarSync,
  CircleX,
  Columns3,
  Inbox,
  MessageSquare,
  NotebookPen,
  ShieldX,
  StickyNote,
  TriangleAlert,
  Undo2,
  UsersRound,
  GitBranch,
  Coffee,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useRef, type CSSProperties, type ReactNode } from "react";

const ICONS: Record<string, LucideIcon> = {
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  "arrow-up-right": ArrowUpRight,
  "book-open": BookOpen,
  "calendar-check": CalendarCheck,
  "calendar-clock": CalendarClock,
  "calendar-days": CalendarDays,
  "calendar-plus": CalendarPlus,
  "calendar-range": CalendarRange,
  "calendar-x": CalendarX,
  check: Check,
  "check-check": CheckCheck,
  "chevron-down": ChevronDown,
  "chevron-left": ChevronLeft,
  "chevron-right": ChevronRight,
  "circle-check": CircleCheck,
  "clock-4": Clock4,
  "cloud-off": CloudOff,
  eye: Eye,
  "eye-off": EyeOff,
  "layout-grid": LayoutGrid,
  "map-pin": MapPin,
  "file-heart": FileHeart,
  "file-text": FileText,
  "folder-open": FolderOpen,
  house: House,
  info: Info,
  "link-2-off": Link2Off,
  list: List,
  "list-checks": ListChecks,
  lock: Lock,
  "log-out": LogOut,
  mail: Mail,
  network: Network,
  pencil: Pencil,
  search: Search,
  send: Send,
  shield: Shield,
  square: Square,
  "square-check": SquareCheck,
  sun: Sun,
  "tent-tree": TentTree,
  thermometer: Thermometer,
  "user-check": UserCheck,
  "user-round": UserRound,
  users: Users,
  x: X,
  "arrow-up-to-line": ArrowUpToLine,
  "ban": Ban,
  "calendar-sync": CalendarSync,
  "circle-x": CircleX,
  "columns-3": Columns3,
  "inbox": Inbox,
  "message-square": MessageSquare,
  "notebook-pen": NotebookPen,
  "shield-x": ShieldX,
  "sticky-note": StickyNote,
  "triangle-alert": TriangleAlert,
  "undo-2": Undo2,
  "users-round": UsersRound,
  "git-branch": GitBranch,
  "coffee": Coffee,
};

/** The lookup itself, so a screen group can add the icons its menu items name. */
export const DESK_ICONS = ICONS;

/** An icon by its lucide name, as `nav.ts` and the comp spell them. Stroke 2, as the comp draws them. */
export function Icon({ name, size = 18, flip = false }: { name: string; size?: number; flip?: boolean }) {
  const Glyph = ICONS[name];
  if (Glyph === undefined) return null;
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={flip ? "pd-flip" : undefined} />;
}

/** A number or a code: mono 500/600, kept whole and left to right inside any page (P1a-F16). */
export function Fig({ children, strong = false }: { children: ReactNode; strong?: boolean }) {
  return (
    <bdi className={`pd-fig${strong ? " pd-fig--strong" : ""}`} dir="ltr">
      {children}
    </bdi>
  );
}

/** A date in words: in mono, but it keeps the page's own direction, because Arabic spells its months. */
export function DateFig({ children }: { children: ReactNode }) {
  return <bdi className="pd-fig">{children}</bdi>;
}

/** A name or an address someone typed, isolated inside a mirrored page. */
export function Latin({ children }: { children: ReactNode }) {
  return <bdi dir="auto">{children}</bdi>;
}

/** Up to two initials, for a tile. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter((w) => w !== "");
  const first = words[0]?.[0] ?? "";
  const last = words.length > 1 ? (words[words.length - 1]?.[0] ?? "") : "";
  return `${first}${last}`.toUpperCase();
}

/** A person's tile, in their own tint (the comp's `tile()`). Decorative: the name is always beside it. */
export function PersonTile({ name, tint, size }: { name: string; tint?: string | null; size: 20 | 28 | 30 | 32 | 34 | 36 | 42 | 44 | 56 }) {
  const style = { "--pd-tint": tint ?? "var(--fg-subtle)", "--pd-tile": `${String(size)}px`, "--pd-tile-r": `${String(Math.round(size * 0.3))}px`, "--pd-tile-f": `${String(Math.max(9, Math.round(size * 0.36)))}px` } as CSSProperties;
  return (
    <span className="pd-tile" style={style} aria-hidden="true">
      {initials(name)}
    </span>
  );
}

export function Skeleton({ height, width }: { height: number; width?: number }) {
  return <div className="pd-skel" style={{ blockSize: height, ...(width === undefined ? {} : { inlineSize: width }) }} />;
}

/** A field's error, tied to it by id. */
export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <div id={id} className="pd-err" role="alert">
      {children}
    </div>
  );
}

/** What a keyboard can reach, as the sheet's trap and the screen's scroller count it. */
export const FOCUSABLE = "a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex='-1'])";

/**
 * A sheet's frame: `alertdialog` for a step that cannot be undone. Focus starts
 * on its first field or button and stays inside; Escape and the scrim close it;
 * focus goes back to what opened it.
 */
export function Sheet({ labelledBy, describedBy, alert = false, onClose, children }: { labelledBy: string; describedBy?: string; alert?: boolean; onClose: () => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    // The page behind is inert while the sheet is up (P2a-F40): every sibling on the way up to <body>,
    // except the live region and the toasts, which must still be heard.
    const stilled: HTMLElement[] = [];
    for (let node = box.current?.parentElement ?? null; node !== null && node !== document.body; node = node.parentElement) {
      for (const other of Array.from(node.parentElement?.children ?? [])) {
        if (other === node || !(other instanceof HTMLElement) || other.hasAttribute("inert") || other.matches("[aria-live], .pd-toasts, script, style")) continue;
        other.setAttribute("inert", "");
        stilled.push(other);
      }
    }
    // A sheet names the control it starts on with `data-autofocus`; otherwise its first field or button.
    const named = box.current?.querySelector<HTMLElement>("[data-autofocus]") ?? null;
    const first = named ?? box.current?.querySelector<HTMLElement>("input:not([type=hidden]), textarea, select, button") ?? null;
    first?.focus();
    // A sheet that reads before it draws (I'm off sick) names its control only once it has: focus moves there then,
    // unless the person has already moved it themselves (P1b-F33).
    let waiting: MutationObserver | null = null;
    if (named === null && box.current !== null && typeof MutationObserver !== "undefined") {
      const sheet = box.current;
      waiting = new MutationObserver(() => {
        const late = sheet.querySelector<HTMLElement>("[data-autofocus]");
        if (late === null) return;
        waiting?.disconnect();
        const now = document.activeElement;
        if (now === first || now === null || now === document.body || !sheet.contains(now)) late.focus();
      });
      waiting.observe(sheet, { childList: true, subtree: true });
    }
    return () => {
      waiting?.disconnect();
      for (const other of stilled) other.removeAttribute("inert");
      before?.focus?.();
    };
  }, []);
  const onKey = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.stopPropagation();
      onClose();
      return;
    }
    if (e.key !== "Tab" || box.current === null) return;
    const all = Array.from(box.current.querySelectorAll<HTMLElement>(FOCUSABLE));
    if (all.length === 0) return;
    const first = all[0]!;
    const last = all[all.length - 1]!;
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };
  return (
    <div className="pd-scrim" onMouseDown={(e) => e.target === e.currentTarget && onClose()} onKeyDown={onKey}>
      <div ref={box} role={alert ? "alertdialog" : "dialog"} aria-modal="true" aria-labelledby={labelledBy} aria-describedby={describedBy} className="pd-sheet">
        {children}
      </div>
    </div>
  );
}
