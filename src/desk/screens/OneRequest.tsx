/**
 * One request at its own address (`time-off/<id>`, S31): what a mail's
 * "Open the request" opens. The person sees their own request as on My time
 * off, open on its story and moves; whoever decides it sees the decision; a
 * stranger, or a request that is gone, sees one plain "can't open" page. The
 * link only opens: nothing is decided by following it.
 */
import { useEffect } from "react";

import { useEnv, useMe, useOff, useRead } from "../env.tsx";
import { useZone } from "../format.ts";
import { useDeskT } from "../i18n/index.ts";
import { firstViewFor } from "../nav.ts";
import { go, useDesk } from "../store.ts";
import { dayIn } from "../time.ts";
import { Icon, Skeleton } from "../ui.tsx";
import { SectionFailed } from "./home/parts.tsx";
import { lightsOf, readOneRequest } from "./item/reads.ts";
import { DecideCard } from "./manager/Decide.tsx";
import { RequestRow } from "./TimeOff.tsx";

export function OneRequest() {
  const id = useDesk((s) => s.opening?.id ?? null);
  return id === null ? <CantOpen /> : <Opened key={id} id={id} />;
}

function Opened({ id }: { id: string }) {
  const { door } = useEnv();
  const me = useMe();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const read = useRead((d) => readOneRequest(d, me, id), [id, me.employee.id, stamp]);
  const lights = read.state === "ready" ? lightsOf(read.value) : null;
  useEffect(() => {
    useDesk.setState((s) => (s.opening === null || s.opening.id !== id || s.opening.lights === lights ? s : { opening: { id, lights } }));
  }, [id, lights]);

  if (read.state === "loading") return <Skeleton height={240} />;
  if (read.state === "failed") return <SectionFailed onRetry={read.reload} />;
  const value = read.value;
  if (value.kind === "none") return <CantOpen />;
  if (value.kind === "decide") return <DecideCard id={id} />;
  return (
    <div className="pd-to">
      <section className="pd-to-group">
        <RequestRow row={value.row} mine={value.mine} today={today} onMoved={read.reload} open />
      </section>
      <div className="pd-to-top">
        <button type="button" className="pd-to-secondary" onClick={() => go("timeoff")}>
          <Icon name="calendar-range" size={16} />
          {t("timeoff.item.all")}
        </button>
      </div>
    </div>
  );
}

/** A request that is gone, or none of this person's business: the same page, so it says nothing about which. */
function CantOpen() {
  const t = useDeskT();
  const { door } = useEnv();
  const off = useOff();
  return (
    <section className="pd-h-card pd-dc-big">
      <span className="pd-h-ic pd-h-ic--muted">
        <Icon name="inbox" size={20} />
      </span>
      <h2 className="pd-dc-big-title">{t("timeoff.item.none")}</h2>
      <p className="pd-dc-line">{t("timeoff.item.noneBody")}</p>
      <button type="button" className="pd-dc-btn" onClick={() => go(firstViewFor(door.who().roles, off))}>
        {t("timeoff.item.home")}
      </button>
    </section>
  );
}
