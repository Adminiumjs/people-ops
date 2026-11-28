/**
 * Approvals (comp D05, D06, D10; script 1121-1170): what waits for this person
 * to decide, in the parts the server's `as` puts each line in, and the limited
 * days they may compare (D11's way in, comp 964).
 *
 * THE CLIENT DECIDES NOTHING. The queue is the server's `decidersOf`, a page at
 * a time, and its badge the server's count. "Queue clear" is drawn only when
 * the queue the server answered is empty (P2a-F18).
 */
import { useEffect, useId, useState } from "react";

import { useEnv, useRead } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import type { LeaveQueueLine } from "../../leave.ts";
import { openContested, useDesk } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Icon, Skeleton } from "../../ui.tsx";
import { same, text } from "../../wire.ts";
import { Empty, SectionFailed } from "../home/parts.tsx";
import { badgeOf, queueGroups, type QueueGroup } from "./model.ts";
import { QueueRow, useRange } from "./parts.tsx";
import { readLimits, readMore, readQueue, readTypes } from "./reads.ts";

const TITLE: Record<QueueGroup, DeskKey> = { "next-up": "mgr.q.next-up", cover: "mgr.q.cover", manager: "mgr.q.manager", hr: "mgr.q.hr" };
const SUB: Partial<Record<QueueGroup, DeskKey>> = { "next-up": "mgr.q.nextBody", cover: "mgr.q.coverBody", hr: "mgr.q.hrBody" };

export function Approvals() {
  const { door } = useEnv();
  const t = useDeskT();
  const zone = useZone();
  const today = dayIn(door.now(), zone);
  const stamp = useDesk((s) => s.stamp);
  const queue = useRead((d) => readQueue(d), [stamp]);
  const types = useRead((d) => readTypes(d), []);
  const [more, setMore] = useState<{ lines: LeaveQueueLine[]; cursor: string | null } | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);

  useEffect(() => {
    if (queue.state === "ready") useDesk.setState({ badge: badgeOf(queue.value.badge) });
  }, [queue]);

  if (queue.state === "loading") return <Skeleton height={240} />;
  if (queue.state === "failed") return <SectionFailed onRetry={queue.reload} />;

  const lines = [...queue.value.lines, ...(more?.lines ?? [])];
  const cursor = more === null ? queue.value.nextCursor : more.cursor;
  const known = types.state === "ready" ? types.value : [];
  const showMore = async () => {
    if (cursor === null) return;
    setLoadingMore(true);
    try {
      const page = await readMore(door, cursor);
      setMore((was) => ({ lines: [...(was?.lines ?? []), ...page.lines], cursor: page.nextCursor }));
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="pd-ap">
      {lines.length === 0 ? (
        <section className="pd-h-card">
          <Empty icon="coffee" tone="pos" title={t("mgr.q.clear")} body={t("mgr.q.clearBody")} />
        </section>
      ) : (
        queueGroups(lines).map(({ group, lines: mine }) => <QueuePart key={group} group={group} lines={mine} types={known} today={today} />)
      )}
      {cursor !== null && (
        <button type="button" className="pd-to-btn pd-ap-more" disabled={loadingMore} onClick={() => void showMore()}>
          {t("mgr.q.more")}
        </button>
      )}
      <LimitedDays />
    </div>
  );
}

function QueuePart({ group, lines, types, today }: { group: QueueGroup; lines: LeaveQueueLine[]; types: Parameters<typeof QueueRow>[0]["types"]; today: string }) {
  const t = useDeskT();
  const id = useId();
  const sub = SUB[group];
  return (
    <section aria-labelledby={id} className={`pd-h-card pd-ap-part${group === "next-up" ? " pd-ap-part--up" : group === "cover" ? " pd-ap-part--cover" : ""}`}>
      <div className="pd-ap-part-head">
        {group === "next-up" && (
          <span className="pd-h-ic pd-ap-ic--warn">
            <Icon name="arrow-up-to-line" size={17} />
          </span>
        )}
        {group === "cover" && (
          <span className="pd-h-ic pd-h-ic--accent">
            <Icon name="user-check" size={17} />
          </span>
        )}
        <h2 id={id} className="pd-h-card-title pd-ap-part-title">
          {t(TITLE[group])}
        </h2>
        <span className="pd-ap-count">
          <bdi className="pd-fig">{lines.length}</bdi>
        </span>
      </div>
      {sub !== undefined && <p className="pd-ap-part-sub">{t(sub)}</p>}
      <div className="pd-ap-rows">
        {lines.map((line) => (
          <QueueRow key={line.id} line={line} types={types} today={today} />
        ))}
      </div>
    </section>
  );
}

/** The limits this person's role reads, each opening Contested days. Drawn only when there is one. */
function LimitedDays() {
  const { door } = useEnv();
  const t = useDeskT();
  const fmt = useFmt();
  const zone = useZone();
  const range = useRange();
  const today = dayIn(door.now(), zone);
  const id = useId();
  const read = useRead((d) => readLimits(d, today), [today]);
  if (read.state !== "ready" || read.value.limits.length === 0) return null;
  const { limits, departments } = read.value;
  return (
    <section aria-labelledby={id} className="pd-h-card pd-ap-part">
      <div className="pd-ap-part-head">
        <span className="pd-h-ic pd-ap-ic--warn">
          <Icon name="columns-3" size={17} />
        </span>
        <h2 id={id} className="pd-h-card-title pd-ap-part-title">
          {t("mgr.con.entry")}
        </h2>
      </div>
      <div className="pd-ap-rows">
        {limits.map((limit) => {
          const team = text(departments.find((d) => same(d.id, limit["department_id"]))?.["name"]) ?? t("mgr.con.everyone");
          const closes = text(limit["requests_close_on"]);
          return (
            <button key={String(limit.id)} type="button" className="pd-h-row pd-ap-row" onClick={() => openContested(String(limit.id))}>
              <span className="pd-h-grow">
                <span className="pd-h-row-title">{t("mgr.con.entryRow", { team, from: fmt.dayNear(text(limit["first_day"])), to: fmt.dayNear(text(limit["last_day"])) })}</span>
                <span className="pd-h-row-meta">
                  {t("mgr.con.entryMeta", { places: String(limit["places"] ?? "") })}
                  {closes !== null && (
                    <>
                      {" · "}
                      {t("mgr.con.closes")} <bdi className="pd-fig">{range(closes, closes)}</bdi>
                    </>
                  )}
                </span>
              </span>
              <span className="pd-ap-chip pd-ap-chip--info">{t("mgr.con.compare")}</span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** The top line: "{n} to decide", from the badge the server counted. */
export function ApprovalsSub() {
  const t = useDeskT();
  const badge = useDesk((s) => s.badge);
  return <>{t("mgr.q.sub", { n: badge ?? "0" })}</>;
}
