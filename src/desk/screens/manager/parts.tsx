/**
 * The manager's side's small parts: one line of the queue (comp `qRow`, 753-761),
 * the type or "Time off" chip, and the line under a sheet's field.
 */
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import type { LeaveQueueLine } from "../../leave.ts";
import { openDecide } from "../../store.ts";
import type { Day } from "../../time.ts";
import { Icon, Latin, PersonTile } from "../../ui.tsx";
import type { Row } from "../../wire.ts";
import { tintOf } from "../timeoff/model.ts";
import { chipOf, type LineChip } from "./model.ts";
import { typeName } from "./reads.ts";

const CHIP: Record<LineChip, DeskKey> = { change: "mgr.chip.change", back: "mgr.chip.back", cancel: "mgr.chip.cancel", step2: "mgr.chip.step2" };

/** A request's span in words, one day or two. */
export function useRange(): (from: string | null, to: string | null) => string {
  const t = useDeskT();
  const fmt = useFmt();
  return (from, to) => (from === null ? "" : to === null || to === from ? fmt.dayNear(from) : t("mgr.q.range", { from: fmt.dayNear(from), to: fmt.dayNear(to) }));
}

/** The type's name in its colour, or "Time off" where this person may not read the type (S15q). */
export function TypeChip({ type, types }: { type: { id: string; code: string } | undefined; types: readonly Row[] }) {
  const t = useDeskT();
  const name = typeName(types, type, t);
  return (
    <span className="pd-ap-chip pd-ap-chip--type" style={{ "--pd-chip": type === undefined ? "var(--fg-subtle)" : tintOf(type.code) } as React.CSSProperties}>
      <span aria-hidden="true" className="pd-ap-chip-dot" />
      {name ?? t("mgr.q.timeOff")}
    </span>
  );
}

export function QueueRow({ line, types, today }: { line: LeaveQueueLine; types: readonly Row[]; today: Day }) {
  const t = useDeskT();
  const fmt = useFmt();
  const range = useRange();
  const chip = chipOf(line, today);
  const waiting = line.status === "pending";
  return (
    <button type="button" className="pd-h-row pd-ap-row" onClick={() => openDecide(line.id)}>
      <PersonTile name={line.name} size={36} />
      <span className="pd-h-grow">
        <span className="pd-h-row-title">
          <Latin>{line.name}</Latin>
        </span>
        <span className="pd-ap-chips">
          <TypeChip type={line.type} types={types} />
          <span className={`pd-ap-chip pd-ap-chip--dates${waiting ? " pd-ap-chip--waiting" : ""}`}>
            <bdi className="pd-fig">{range(line.first_day, line.last_day)}</bdi>
            {" · "}
            <bdi className="pd-fig">{fmt.units(line.units)}</bdi>
          </span>
          {chip !== null && <span className="pd-ap-chip pd-ap-chip--info">{t(CHIP[chip])}</span>}
        </span>
      </span>
      <span className="pd-h-chev">
        <Icon name="chevron-right" size={16} flip />
      </span>
    </button>
  );
}
