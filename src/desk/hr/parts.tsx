/**
 * The HR screens' parts: the comp's one renderer (Desk comp 166-503, styles
 * 655-742) as React. A card, rows, key-values, buttons, fields, a switch, a
 * segment, a table, a banner, stats and an empty state, each at the comp's
 * sizes. Figures go through `Fig` (mono 500/600, 77 BN-05).
 *
 * Setup screens are for a computer (comp 812): under the desk's phone width
 * they say "Open this on a computer" and draw nothing else.
 */
import { ArchiveRestore, Ban, BellOff, Briefcase, Building2, Flag, UsersRound, Calendar, CalendarOff, DoorClosed, DoorOpen, EyeOff, FlaskConical, Hash, ListPlus, ListX, Megaphone, Power, Save, BarChart3, FileLock, Upload, CalendarCheck, CircleAlert, CircleStop, Contact, Copy, FileBarChart, FilePen, FileSpreadsheet, FileUp, KeyRound, ListTodo, Loader, MapPin, Monitor, Play, Plus, Printer, RefreshCw, Repeat, Rocket, Scale, ShieldCheck, PartyPopper, Hourglass, Handshake, ScrollText, Server, Settings, ShieldX, Trash2, TriangleAlert, Undo, Undo2, UserPlus, UserX, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

import { useDeskT } from "../i18n/index.ts";
import { DESK_ICONS, FieldError, Icon as DeskIcon, PersonTile } from "../ui.tsx";
import "./hr.css";

/** The icons the HR screens add to the desk's own, by the comp's lucide names. */
const HR_ICONS: Record<string, LucideIcon> = {
  "archive-restore": ArchiveRestore,
  "bar-chart-3": BarChart3,
  copy: Copy,
  "file-bar-chart": FileBarChart,
  "file-lock": FileLock,
  "file-pen": FilePen,
  "file-spreadsheet": FileSpreadsheet,
  loader: Loader,
  "refresh-cw": RefreshCw,
  repeat: Repeat,
  "scroll-text": ScrollText,
  server: Server,
  "undo-2": Undo2,
  "calendar-check": CalendarCheck,
  "circle-alert": CircleAlert,
  "circle-stop": CircleStop,
  contact: Contact,
  "file-up": FileUp,
  "key-round": KeyRound,
  "list-todo": ListTodo,
  "map-pin": MapPin,
  monitor: Monitor,
  play: Play,
  plus: Plus,
  printer: Printer,
  rocket: Rocket,
  scale: Scale,
  settings: Settings,
  "shield-x": ShieldX,
  "trash-2": Trash2,
  "triangle-alert": TriangleAlert,
  undo: Undo,
  upload: Upload,
  "user-plus": UserPlus,
  "user-x": UserX,
  "bell-off": BellOff,
  calendar: Calendar,
  "calendar-off": CalendarOff,
  "door-closed": DoorClosed,
  "door-open": DoorOpen,
  "eye-off": EyeOff,
  "flask-conical": FlaskConical,
  hash: Hash,
  "list-plus": ListPlus,
  "list-x": ListX,
  megaphone: Megaphone,
  power: Power,
  save: Save,
  "shield-check": ShieldCheck,
  "party-popper": PartyPopper,
  hourglass: Hourglass,
  handshake: Handshake,
  ban: Ban,
  briefcase: Briefcase,
  "building-2": Building2,
  flag: Flag,
  "users-round": UsersRound,
};

// The HR menu items name some of these, and the shell draws them through the desk's own lookup.
Object.assign(DESK_ICONS, HR_ICONS);

/** An icon by its lucide name: the HR set first, then the desk's. */
export function Icon({ name, size = 18, flip = false }: { name: string; size?: number; flip?: boolean }) {
  const Glyph = HR_ICONS[name];
  if (Glyph === undefined) return <DeskIcon name={name} size={size} flip={flip} />;
  return <Glyph size={size} strokeWidth={2} aria-hidden="true" className={flip ? "pd-flip" : undefined} />;
}

export type Tone = "pos" | "warn" | "info" | "danger" | "neutral" | "accent";

/** A page: one column, or main and side on a computer (comp 815). `wide` widens it to 1040. */
export function Page({ main, side, wide = false, desktopOnly = false }: { main: ReactNode; side?: ReactNode; wide?: boolean; desktopOnly?: boolean }) {
  const t = useDeskT();
  const page = (
    <div className={`pd-x-page${side === undefined ? "" : " pd-x-page--two"}${wide || side !== undefined ? " pd-x-page--wide" : ""}`}>
      <div className="pd-x-col">{main}</div>
      {side !== undefined && <div className="pd-x-col">{side}</div>}
    </div>
  );
  if (!desktopOnly) return page;
  return (
    <>
      <div className="pd-x-desk">{page}</div>
      <div className="pd-x-bare" role="status">
        <span className="pd-x-bare-ic">
          <Icon name="monitor" size={26} />
        </span>
        <h2 className="pd-x-bare-title">{t("hr.computer.title")}</h2>
        <p className="pd-x-bare-body">{t("hr.computer.body")}</p>
      </div>
    </>
  );
}

export function Card({ title, sub, icon, iconTone = "accent", badge, badgeTone = "neutral", badgeMono = false, tone = "base", onClose, print = false, children, label }: {
  title?: ReactNode;
  sub?: ReactNode;
  icon?: string;
  iconTone?: Tone;
  badge?: ReactNode;
  badgeTone?: Tone;
  badgeMono?: boolean;
  tone?: "base" | "soft" | "flat";
  onClose?: () => void;
  print?: boolean;
  label?: string;
  children?: ReactNode;
}) {
  const t = useDeskT();
  const heading = useId();
  return (
    <section className={`pd-x-card pd-x-card--${tone}`} aria-labelledby={title === undefined ? undefined : heading} aria-label={title === undefined ? label : undefined} data-pd-print={print ? "1" : undefined}>
      {title !== undefined && (
        <div className="pd-x-card-head">
          {icon !== undefined && (
            <span className={`pd-x-ic pd-x-ic--${iconTone}`}>
              <Icon name={icon} size={18} />
            </span>
          )}
          <div className="pd-x-grow">
            <h2 id={heading} className="pd-x-card-title">
              {title}
            </h2>
            {sub !== undefined && sub !== null && <p className="pd-x-card-sub">{sub}</p>}
          </div>
          {badge !== undefined && badge !== null && <span className={badgeMono ? "pd-x-mono-chip" : `pd-x-pill pd-x-pill--${badgeTone}`}>{badge}</span>}
          {onClose !== undefined && (
            <button type="button" className="pd-x-close" aria-label={t("shell.close")} onClick={onClose}>
              <Icon name="x" size={18} />
            </button>
          )}
        </div>
      )}
      {children}
    </section>
  );
}

export function P({ kind = "muted", children, id }: { kind?: "muted" | "small" | "strong" | "mono" | "big"; children: ReactNode; id?: string }) {
  return (
    <p id={id} className={`pd-x-p pd-x-p--${kind}`}>
      {children}
    </p>
  );
}

export function Pill({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return <span className={`pd-x-pill pd-x-pill--${tone}`}>{children}</span>;
}

/** A code or a figure in a chip (comp `cm`). A chip with words in it (a version, a day) takes `dir="auto"`, so it reads in the page's direction. */
export function MonoChip({ children, dir = "ltr" }: { children: ReactNode; dir?: "ltr" | "auto" }) {
  return (
    <bdi className="pd-x-mono-chip" dir={dir}>
      {children}
    </bdi>
  );
}

export function Rows({ children, label }: { children: ReactNode; label?: string }) {
  return (
    <ul className="pd-x-rows" aria-label={label}>
      {children}
    </ul>
  );
}

export function Row({ title, meta, chips, value, person, icon, iconTone = "accent", btn, onBtn, onClick, compact = false, indent = 0 }: {
  title: ReactNode;
  meta?: ReactNode;
  chips?: ReactNode;
  value?: ReactNode;
  person?: { name: string; tint?: string | null };
  icon?: string;
  iconTone?: Tone;
  btn?: string;
  onBtn?: () => void;
  onClick?: () => void;
  compact?: boolean;
  indent?: number;
}) {
  const body = (
    <>
      {person !== undefined && <PersonTile name={person.name} tint={person.tint ?? null} size={36} />}
      {person === undefined && icon !== undefined && (
        <span className={`pd-x-ic pd-x-ic--${iconTone} pd-x-ic--36`}>
          <Icon name={icon} size={17} />
        </span>
      )}
      <span className="pd-x-row-text">
        <span className="pd-x-row-title">{title}</span>
        {meta !== undefined && meta !== null && <span className="pd-x-row-meta">{meta}</span>}
        {chips !== undefined && chips !== null && <span className="pd-x-chips">{chips}</span>}
      </span>
      {value !== undefined && <span className="pd-x-row-value">{value}</span>}
      {btn !== undefined && (
        <button
          type="button"
          className="pd-x-row-btn"
          onClick={(e) => {
            e.stopPropagation();
            onBtn?.();
          }}
        >
          {btn}
        </button>
      )}
    </>
  );
  const style = indent > 0 ? { marginInlineStart: indent } : undefined;
  if (onClick === undefined)
    return (
      <li className={`pd-x-row${compact ? " pd-x-row--compact" : ""}`} style={style}>
        {body}
      </li>
    );
  return (
    <li className="pd-x-row-item" style={style}>
      <button type="button" className={`pd-x-row pd-x-row--click${compact ? " pd-x-row--compact" : ""}`} onClick={onClick}>
        {body}
        <Icon name="chevron-right" size={16} flip />
      </button>
    </li>
  );
}

/** Labelled values (comp `KV`). A figure's value is mono. */
export function KV({ items, min = 150 }: { items: readonly (readonly [ReactNode, ReactNode, boolean?] | null)[]; min?: number }) {
  return (
    <dl className="pd-x-kv" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${String(min)}px, 1fr))` }}>
      {items
        .filter((one): one is readonly [ReactNode, ReactNode, boolean?] => one !== null)
        .map(([label, value, mono], index) => (
          <div key={index} className="pd-x-kv-item">
            <dt className="pd-x-kv-label">{label}</dt>
            <dd className={mono === true ? "pd-x-kv-value pd-x-kv-value--mono" : "pd-x-kv-value"} dir={mono === true ? "ltr" : undefined}>
              {value}
            </dd>
          </div>
        ))}
    </dl>
  );
}

export type BtnKind = "pri" | "sec" | "danger" | "dangerPri" | "ghost";

export function Btn({ kind = "sec", icon, onClick, disabled = false, busy = false, full = false, describedBy, children, type = "button", id }: {
  /** For a screen that moves focus onto this button once the layout around it has changed. */
  id?: string;
  kind?: BtnKind;
  icon?: string;
  onClick?: () => void;
  disabled?: boolean;
  busy?: boolean;
  full?: boolean;
  describedBy?: string;
  children: ReactNode;
  type?: "button" | "submit";
}) {
  return (
    // Busy, it stays focusable (aria-disabled, the click ignored): a disabled button drops the keyboard's focus to the page.
    <button id={id} type={type} className={`pd-x-btn pd-x-btn--${kind}${full ? " pd-x-btn--full" : ""}`} onClick={busy ? undefined : onClick} disabled={disabled} aria-disabled={busy || undefined} aria-busy={busy || undefined} aria-describedby={describedBy}>
      {icon !== undefined && <Icon name={icon} size={16} />}
      <span>{children}</span>
    </button>
  );
}

export function Btns({ layout = "row", children }: { layout?: "row" | "end" | "stack"; children: ReactNode }) {
  return <div className={`pd-x-btns pd-x-btns--${layout}`}>{children}</div>;
}

export interface FieldProps {
  id: string;
  label: ReactNode;
  value: string;
  onChange: (value: string) => void;
  kind?: "input" | "select" | "area";
  req?: boolean;
  hint?: ReactNode;
  error?: ReactNode;
  options?: readonly (readonly [string, string])[];
  dir?: "ltr" | "rtl" | "auto";
  placeholder?: string;
  type?: "text" | "email" | "date" | "number";
  inputMode?: "numeric" | "decimal" | "email" | "text";
}

/** A labelled field (comp `F`): its hint and its error tied to it by id. */
export function Field({ id, label, value, onChange, kind = "input", req = false, hint, error, options = [], dir, placeholder, type = "text", inputMode }: FieldProps) {
  const t = useDeskT();
  const hintId = `${id}-h`;
  const errId = `${id}-e`;
  const bad = error !== undefined && error !== null && error !== false;
  const desc = [hint !== undefined ? hintId : null, bad ? errId : null].filter((one) => one !== null).join(" ") || undefined;
  const common = { id, "aria-invalid": bad || undefined, "aria-describedby": desc, className: `pd-x-ctl${bad ? " pd-x-ctl--bad" : ""}${kind === "area" ? " pd-x-ctl--area" : ""}` };
  return (
    <div className="pd-x-field">
      <label htmlFor={id} className="pd-x-label">
        {label}
        {req && <span className="pd-x-req"> · {t("hr.required")}</span>}
      </label>
      {hint !== undefined && (
        <p id={hintId} className="pd-x-hint">
          {hint}
        </p>
      )}
      {kind === "select" ? (
        <select {...common} value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map(([v, l]) => (
            <option key={v} value={v}>
              {l}
            </option>
          ))}
        </select>
      ) : kind === "area" ? (
        <textarea {...common} value={value} rows={3} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} dir={dir} />
      ) : (
        <input {...common} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" spellCheck={false} dir={dir} inputMode={inputMode} />
      )}
      {bad && <FieldError id={errId}>{error}</FieldError>}
    </div>
  );
}

/** An on-off switch (comp `Sw`): 52 by 44. */
export function Switch({ id, label, sub, on, onToggle, disabled = false }: { id: string; label: ReactNode; sub?: ReactNode; on: boolean; onToggle: () => void; disabled?: boolean }) {
  return (
    <div className="pd-x-switch-row">
      <span className="pd-x-grow">
        <label htmlFor={id} className="pd-x-switch-label">
          {label}
        </label>
        {sub !== undefined && <span className="pd-x-switch-sub">{sub}</span>}
      </span>
      <button id={id} type="button" role="switch" aria-checked={on} className={`pd-x-switch${on ? " pd-x-switch--on" : ""}`} onClick={onToggle} disabled={disabled}>
        <span className="pd-x-knob" />
      </button>
    </div>
  );
}

/** A segmented choice (comp `Seg`). */
export function Seg({ label, options }: { label: string; options: readonly { label: ReactNode; on: boolean; onClick: () => void; count?: number }[] }) {
  return (
    <div className="pd-x-seg" role="group" aria-label={label}>
      {options.map((one, index) => (
        <button key={index} type="button" className={`pd-x-seg-opt${one.on ? " pd-x-seg-opt--on" : ""}`} aria-pressed={one.on} onClick={one.onClick}>
          {one.label}
          {one.count !== undefined && <span className="pd-x-mono-chip">{one.count}</span>}
        </button>
      ))}
    </div>
  );
}

export interface Cell {
  text: ReactNode;
  sub?: ReactNode;
  mono?: boolean;
  bold?: boolean;
  tone?: Tone;
  person?: { name: string; tint?: string | null };
  btn?: string;
  onBtn?: () => void;
  end?: boolean;
}

/** A table (comp `Tbl`): it scrolls inside its card, never the page. */
export function Table({ cols, rows, minWidth = 560, caption }: { cols: readonly ReactNode[]; rows: readonly { key: string; cells: readonly Cell[] }[]; minWidth?: number; caption?: string }) {
  return (
    <div className="pd-x-table-wrap">
      <table className="pd-x-table" style={{ minInlineSize: minWidth }}>
        {caption !== undefined && <caption className="pd-sr-only">{caption}</caption>}
        <thead>
          <tr>
            {/* A column with no name (a row's button) is an empty cell, not a header with nothing to say. */}
            {cols.map((col, index) =>
              col === "" || col === null || col === undefined ? (
                <td key={index} />
              ) : (
                <th key={index} scope="col">
                  {col}
                </th>
              ),
            )}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key}>
              {row.cells.map((cell, index) => (
                <td key={index} className={cell.end === true ? "pd-x-td--end" : undefined}>
                  <span className="pd-x-td">
                    {cell.person !== undefined && <PersonTile name={cell.person.name} tint={cell.person.tint ?? null} size={28} />}
                    <span className="pd-x-td-text">
                      <span className={`${cell.mono === true ? "pd-x-td-mono" : cell.bold === true ? "pd-x-td-bold" : "pd-x-td-plain"}${cell.tone === undefined ? "" : ` pd-x-tone--${cell.tone}`}`} dir={cell.mono === true ? "ltr" : undefined}>
                        {cell.text}
                      </span>
                      {cell.sub !== undefined && <span className="pd-x-td-sub">{cell.sub}</span>}
                    </span>
                    {cell.btn !== undefined && (
                      <button type="button" className="pd-x-td-btn" onClick={cell.onBtn}>
                        {cell.btn}
                      </button>
                    )}
                  </span>
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Banner({ tone = "info", icon = "info", title, children, act, onAct, role }: { tone?: Tone; icon?: string; title?: ReactNode; children: ReactNode; act?: string; onAct?: () => void; role?: "status" | "alert" | "note" }) {
  return (
    <div className={`pd-x-banner pd-x-banner--${tone}`} role={role ?? (tone === "danger" || tone === "warn" ? "note" : undefined)}>
      <Icon name={icon} size={17} />
      <div className="pd-x-grow pd-x-banner-text">
        {title !== undefined && <strong className="pd-x-banner-title">{title}</strong>}
        <span className="pd-x-banner-body">{children}</span>
        {act !== undefined && (
          <button type="button" className="pd-x-banner-act" onClick={onAct}>
            {act}
          </button>
        )}
      </div>
    </div>
  );
}

/** Figures in tiles (comp `Stats`). */
export function Stats({ items, min = 140 }: { items: readonly { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: Tone }[]; min?: number }) {
  return (
    <div className="pd-x-stats" style={{ gridTemplateColumns: `repeat(auto-fit, minmax(${String(min)}px, 1fr))` }}>
      {items.map((one, index) => (
        <div key={index} className={`pd-x-stat${one.tone === undefined ? "" : ` pd-x-stat--${one.tone}`}`}>
          <span className="pd-x-stat-label">{one.label}</span>
          <bdi className="pd-x-stat-value" dir="ltr">
            {one.value}
          </bdi>
          {one.sub !== undefined && <span className="pd-x-stat-sub">{one.sub}</span>}
        </div>
      ))}
    </div>
  );
}

export function Empty({ icon, title, children, tone = "pos" }: { icon: string; title: ReactNode; children?: ReactNode; tone?: Tone }) {
  return (
    <div className="pd-x-empty" role="status">
      <span className={`pd-x-ic pd-x-ic--${tone}`}>
        <Icon name={icon} size={18} />
      </span>
      <span className="pd-x-grow">
        <span className="pd-x-empty-title">{title}</span>
        {children !== undefined && <span className="pd-x-empty-body">{children}</span>}
      </span>
    </div>
  );
}

/** A section heading inside a card (comp `H`). */
export function H({ children }: { children: ReactNode }) {
  return <h3 className="pd-x-h">{children}</h3>;
}

/** Done of a total as a ring, with a title and a line beside it (comp `Ring`, 316-322). */
export function Ring({ done, total, title, sub, label }: { done: number; total: number; title: ReactNode; sub?: ReactNode; label: string }) {
  const round = 2 * Math.PI * 26;
  const dash = `${(total === 0 ? 0 : (round * done) / total).toFixed(2)} ${round.toFixed(2)}`;
  return (
    <div className="pd-x-ring-row">
      <span className="pd-x-ring" role="img" aria-label={label}>
        <svg width="64" height="64" viewBox="0 0 64 64" aria-hidden="true">
          <circle cx="32" cy="32" r="26" className="pd-x-ring-track" />
          <circle cx="32" cy="32" r="26" className="pd-x-ring-fill" strokeDasharray={dash} />
        </svg>
        <bdi className="pd-x-ring-figure" dir="ltr" aria-hidden="true">
          {done}/{total}
        </bdi>
      </span>
      <span className="pd-x-ring-text">
        <span className="pd-x-ring-title">{title}</span>
        {sub !== undefined && <span className="pd-x-ring-sub">{sub}</span>}
      </span>
    </div>
  );
}

/**
 * A checkbox as the comp draws one (`Checks`, 423-436): the whole box is the
 * label, its line under it. `act` is a button beside the box, outside the
 * label, so tapping it never ticks the task.
 */
export function Check({ id, label, sub, subTone, on, onChange, disabled = false, act, onAct }: {
  id: string;
  label: ReactNode;
  sub?: ReactNode;
  subTone?: Tone;
  on: boolean;
  onChange: () => void;
  disabled?: boolean;
  act?: string;
  onAct?: () => void;
}) {
  return (
    <div className={`pd-x-check${on ? " pd-x-check--on" : ""}`}>
      <label htmlFor={id} className="pd-x-check-label">
        <input id={id} type="checkbox" checked={on} onChange={onChange} disabled={disabled} className="pd-x-check-box" />
        <span className="pd-x-check-text">
          <span className="pd-x-check-title">{label}</span>
          {sub !== undefined && sub !== null && <span className={`pd-x-check-sub${subTone === undefined ? "" : ` pd-x-tone--${subTone}`}`}>{sub}</span>}
        </span>
      </label>
      {act !== undefined && (
        <button type="button" className="pd-x-row-btn pd-x-check-act" onClick={onAct}>
          {act}
        </button>
      )}
    </div>
  );
}
