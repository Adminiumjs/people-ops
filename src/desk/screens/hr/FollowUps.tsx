/**
 * Follow-ups: what the morning job did, for HR to follow up (leave.md §3.5,
 * B14-B16). The job runs once a day in each place, at six in the morning
 * there. It tells whoever is next when a request has waited too long (M03),
 * asks a person past the end of a sick report whether they are still off
 * (M11), tells a cover the morning their days start (M12), and tells a leaver
 * on their last day what they are owed (M17). This screen reads what it wrote
 * and what each line is about; it decides and sends nothing.
 *
 * The comp draws none of this for HR (F-D49). A sick report is named as one,
 * never why; a cover's notice names nobody but the cover.
 */
import { useEffect } from "react";

import { useEnv, useRead } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, openDecide } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { DateFig, Latin, Skeleton } from "../../ui.tsx";
import { Card, Empty, P, Page, Pill, Row, Rows, type Tone } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { needsLook, type CoverWhen, type MailState, type StillOffState } from "./followups/model.ts";
import { readFollowUps } from "./followups/reads.ts";
import { runsOf } from "../manager/model.ts";
import { useHr } from "./store.ts";

const STILL: Record<StillOffState, [DeskKey, Tone]> = { unanswered: ["follow.still.unanswered", "warn"], extended: ["follow.still.extended", "info"], back: ["follow.still.back", "pos"] };
const WHEN: Record<CoverWhen, [DeskKey, Tone]> = { today: ["follow.cover.today", "accent"], running: ["follow.cover.running", "neutral"], soon: ["follow.cover.soon", "info"] };
const MAIL: Record<MailState, [DeskKey, Tone]> = { sent: ["follow.owed.sent", "pos"], failed: ["follow.owed.failed", "danger"], going: ["follow.owed.going", "info"], none: ["follow.owed.none", "neutral"] };

export function FollowUpsSub() {
  const t = useDeskT();
  const n = useHr((s) => s.followUps);
  return <>{n === null ? t("follow.sub") : t("follow.subN", {}, n)}</>;
}

export function FollowUps() {
  const t = useDeskT();
  const fmt = useFmt();
  const { door } = useEnv();
  const today = dayIn(door.now(), useZone());
  const read = useRead((d) => readFollowUps(d, today), [today]);
  const n = read.state === "ready" ? needsLook(read.value) : null;
  useEffect(() => useHr.setState({ followUps: n }), [n]);
  if (read.state === "loading") return <Page main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const f = read.value;
  const day = (d: string | null) => (d === null || d === "" ? "—" : fmt.day(d));
  // A kept time comes as an ISO string, or as epoch ms where the engine stores a number.
  const when = (at: string) => (at === "" ? "—" : fmt.dayTime(/^\d+$/.test(at) ? Number(at) : Date.parse(at)));
  return (
    <Page
      main={
        <>
          <P>{t("follow.body")}</P>
          <Card icon="hourglass" title={t("follow.waited.title")} badge={f.waited.length > 0 ? String(f.waited.length) : undefined} badgeTone="warn">
            {f.waited.length === 0 ? (
              <Empty icon="check" title={t("follow.waited.none")} tone="pos" />
            ) : (
              <Rows>
                {f.waited.map((w) => (
                  <Row
                    key={w.requestId}
                    icon="hourglass"
                    iconTone="warn"
                    title={<Latin>{w.person}</Latin>}
                    meta={
                      <>
                        <DateFig>{w.first === w.last ? day(w.first) : `${day(w.first)} – ${day(w.last)}`}</DateFig>
                        {" · "}
                        {w.askedAt === null ? t("follow.waited.metaUp", { up: when(w.wentUpAt) }) : t("follow.waited.meta", { asked: when(w.askedAt), up: when(w.wentUpAt) })}
                      </>
                    }
                    chips={w.told.length === 0 ? null : <Pill tone="neutral">{t("follow.waited.told", { names: fmt.list(w.told) })}</Pill>}
                    btn={t("follow.waited.open")}
                    onBtn={() => go("approvals")}
                  />
                ))}
              </Rows>
            )}
          </Card>
          <Card icon="thermometer" title={t("follow.still.title")}>
            {f.stillOff.length === 0 ? (
              <Empty icon="check" title={t("follow.still.none")} tone="pos" />
            ) : (
              <Rows>
                {f.stillOff.map((s) => {
                  const [key, tone] = STILL[s.state];
                  return (
                    <Row
                      key={s.requestId}
                      icon="thermometer"
                      iconTone="neutral"
                      title={<Latin>{s.person}</Latin>}
                      meta={s.first === s.askedAbout ? t("follow.still.metaOne", { first: day(s.first), asked: when(s.askedAt) }) : t("follow.still.meta", { first: day(s.first), last: day(s.askedAbout), asked: when(s.askedAt) })}
                      chips={<Pill tone={tone}>{t(key, { day: day(s.lastNow) })}</Pill>}
                    />
                  );
                })}
              </Rows>
            )}
          </Card>
          <Card icon="calendar-sync" title={t("follow.back.title")}>
            {f.lost.length === 0 ? (
              <Empty icon="check" title={t("follow.back.none")} tone="pos" />
            ) : (
              <Rows>
                {f.lost.map((l) => (
                  <Row key={l.requestId} icon="calendar-sync" iconTone="neutral" title={<Latin>{l.person}</Latin>} meta={<DateFig>{fmt.list(runsOf(l.days).map((run) => (run.from === run.to ? day(run.from) : `${day(run.from)} – ${day(run.to)}`)))}</DateFig>} btn={t("follow.back.open")} onBtn={() => openDecide(l.requestId)} />
                ))}
              </Rows>
            )}
          </Card>
          <Card icon="handshake" title={t("follow.cover.title")}>
            {f.covering.length === 0 ? (
              <Empty icon="check" title={t("follow.cover.none")} tone="neutral" />
            ) : (
              <Rows>
                {f.covering.map((c) => {
                  const [key, tone] = WHEN[c.when];
                  return (
                    <Row
                      key={c.id}
                      icon="handshake"
                      iconTone="neutral"
                      title={t("follow.cover.line", { cover: c.cover, for: c.forName })}
                      meta={
                        <>
                          <DateFig>{c.from === c.to ? day(c.from) : `${day(c.from)} – ${day(c.to)}`}</DateFig>
                          {c.toldAt !== null ? ` · ${t("follow.cover.told", { when: when(c.toldAt) })}` : c.when === "soon" ? ` · ${t("follow.cover.notTold")}` : null}
                        </>
                      }
                      chips={<Pill tone={tone}>{t(key, { day: day(c.from) })}</Pill>}
                    />
                  );
                })}
              </Rows>
            )}
          </Card>
          <Card icon="door-open" title={t("follow.owed.title")}>
            {f.owed.length === 0 ? (
              <Empty icon="check" title={t("follow.owed.noneYet")} tone="neutral" />
            ) : (
              <Rows>
                {f.owed.map((o) => {
                  const [key, tone] = MAIL[o.mail];
                  return (
                    <Row
                      key={o.noticeId}
                      icon="door-open"
                      iconTone="neutral"
                      title={<Latin>{o.person}</Latin>}
                      meta={t("follow.owed.meta", { last: day(o.lastDay), told: when(o.toldAt) })}
                      value={o.difference === null ? undefined : <bdi dir="ltr">{fmt.units(o.difference)}</bdi>}
                      chips={<Pill tone={tone}>{t(key)}</Pill>}
                    />
                  );
                })}
              </Rows>
            )}
            <P kind="small">{t("follow.owed.note")}</P>
          </Card>
        </>
      }
    />
  );
}
