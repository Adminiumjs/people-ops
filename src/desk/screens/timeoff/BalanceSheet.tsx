/**
 * "Why is my balance this?" (comp E32, markup 978-997, script 1588-1604): each
 * year's dated lots, oldest first, then what was taken, booked, waiting and
 * lapsed, and what is left. Every figure and date is the server's (`state`):
 * a lot's end is the date the server holds for it, never one worked out here
 * (P1b-F17).
 */
import { useId } from "react";

import { useRead } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { closeOverlay, useDesk } from "../../store.ts";
import { DateFig, Fig, Icon, Sheet, Skeleton } from "../../ui.tsx";
import { Rich, SectionFailed } from "../home/parts.tsx";
import { panelOf, type YearPanel } from "./model.ts";

function lotMeta(ahead: boolean, until: string | null): DeskKey {
  if (until === null) return ahead ? "timeoff.bp.fromOpen" : "timeoff.bp.addedOpen";
  return ahead ? "timeoff.bp.from" : "timeoff.bp.added";
}

export function YearSection({ panel }: { panel: YearPanel }) {
  const t = useDeskT();
  const fmt = useFmt();
  const minus = (key: DeskKey, units: number) =>
    units > 0 && (
      <li className="pd-bp-row">
        <span className="pd-bp-what">
          <span className="pd-bp-label">{t(key)}</span>
        </span>
        <span className="pd-bp-amt">−{fmt.units(units)}</span>
      </li>
    );
  const f = panel.figures;
  const title = panel.code === "annual" ? "home.bal.annual" : panel.code === "toil" ? "home.bal.toil" : "home.bal.other";
  return (
    <section className="pd-bp-year">
      <h3 className="pd-bp-title">
        <Rich words={t(title)} fill={{ year: <Fig>{panel.year}</Fig>, name: panel.code }} />
      </h3>
      <ul className="pd-bp-list">
        {panel.lots.map((lot) => (
          <li key={lot.key} className="pd-bp-row">
            <span className="pd-bp-what">
              <span className="pd-bp-label">
                <Rich words={t(lot.label)} fill={{ year: <Fig>{lot.year}</Fig> }} />
              </span>
              <span className="pd-bp-meta">
                <Rich words={t(lotMeta(lot.ahead, lot.until))} fill={{ on: <DateFig>{fmt.dayNear(lot.from)}</DateFig>, to: <DateFig>{fmt.date(lot.until)}</DateFig> }} />
                {" · "}
                <Rich words={t("timeoff.bp.used")} fill={{ used: <DateFig>{fmt.units(lot.used)}</DateFig>, left: <DateFig>{fmt.units(lot.left)}</DateFig> }} />
              </span>
            </span>
            <span className="pd-bp-amt pd-bp-amt--pos">+{fmt.units(lot.amount)}</span>
          </li>
        ))}
        {minus("timeoff.bp.taken", f.taken)}
        {minus("timeoff.bp.booked", f.booked)}
        {minus("timeoff.bp.waiting", f.pending)}
        {minus("timeoff.bp.lapsed", f.lapsed)}
        <li className="pd-bp-row pd-bp-row--left">
          <span className="pd-bp-left">{t("timeoff.bp.left")}</span>
          <span className="pd-bp-left-n">{fmt.units(f.left)}</span>
        </li>
      </ul>
      {f.restored > 0 && (
        <p className="pd-bp-note">
          <Rich words={t("timeoff.bp.restored")} fill={{ units: <DateFig>{fmt.units(f.restored)}</DateFig> }} />
        </p>
      )}
    </section>
  );
}

export function BalanceSheet() {
  const t = useDeskT();
  const id = useId();
  const stamp = useDesk((s) => s.stamp);
  const standing = useRead((d) => d.leave.state(), [stamp]);
  const panels = standing.state === "ready" && standing.value !== null ? panelOf(standing.value) : [];
  return (
    <Sheet labelledBy={id} onClose={closeOverlay}>
      <div className="pd-sk-head">
        <h2 id={id} className="pd-sk-title">
          {t("home.bal.why")}
        </h2>
        <button type="button" className="pd-sk-close" aria-label={t("shell.close")} onClick={closeOverlay}>
          <Icon name="x" size={17} />
        </button>
      </div>
      <div className="pd-bp">
        <p className="pd-bp-sub">{t("timeoff.bp.sub")}</p>
        {standing.state === "loading" ? (
          <Skeleton height={160} />
        ) : standing.state === "failed" ? (
          <SectionFailed onRetry={standing.reload} />
        ) : panels.length === 0 ? (
          <p className="pd-bp-sub">{t("timeoff.bp.empty")}</p>
        ) : (
          panels.map((panel) => <YearSection key={`${panel.typeId}:${String(panel.year)}`} panel={panel} />)
        )}
      </div>
    </Sheet>
  );
}
