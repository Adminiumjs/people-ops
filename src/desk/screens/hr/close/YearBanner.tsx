/**
 * D51: "2026 isn't closed yet", at the top of HR's Home once the year has
 * ended and its close has not run (comp 1598-1601). HR's alone: anyone else
 * reads nothing here, and the server is not asked. A failed read shows
 * nothing: the close screen itself says what holds.
 */
import { useEnv, useRead } from "../../../env.tsx";
import { useZone } from "../../../format.ts";
import { useDeskT } from "../../../i18n/index.ts";
import { go } from "../../../store.ts";
import { dayIn } from "../../../time.ts";
import { Banner, Card } from "../../../hr/parts.tsx";
import { useHr } from "../store.ts";
import { readYearLeftOpen } from "./reads.ts";

export function YearNotClosed() {
  const { door } = useEnv();
  const hr = door.who().roles.includes("hr") && door.hr !== undefined;
  const today = dayIn(door.now(), useZone());
  const open = useRead((d) => (hr ? readYearLeftOpen(d, today).catch(() => null) : Promise.resolve(null)), [hr, today]);
  const t = useDeskT();
  if (open.state !== "ready" || open.value === null) return null;
  const year = open.value;
  return (
    <Card>
      <Banner tone="warn" icon="calendar-clock" title={t("close.open.title", { year: String(year) })} act={t("hr.nav.close")} onAct={() => (useHr.setState({ closeYear: year }), go("close"))}>
        {t("close.open.body", { year: String(year) })}
      </Banner>
    </Card>
  );
}
