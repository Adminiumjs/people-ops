/**
 * People, as HR sees it (comp D18, 1145-1170): everyone, by team, place and
 * status, with how each person signs in; or the organisation as a tree.
 *
 * Each row opens the person's sign-in sheet: where their account stands, and
 * the door's three moves (invite, a new link, suspend). The comp draws these
 * nowhere in D18-D23; they sit here until HR's Person view (D19) lands
 * (F-D2). What may be done is the server's answer (`mayIssue`, `why`), never
 * worked out here.
 */
import { useMemo, useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt } from "../../format.ts";
import { useDeskT, type DeskT } from "../../i18n/index.ts";
import { go, toast } from "../../store.ts";
import { Latin, Sheet, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Field, KV, MonoChip, Page, Pill, Row, Rows, Seg, Table, type Cell } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { ACCESS_KEY, actReasonKey, addedOf, ALL, filtered, NO_FILTER, orgTree, slipOf, STATUS_KEY, STATUS_TONE, suggestSignInName, whyKey, type Filter, type HrPerson } from "./people/model.ts";
import { invitePerson, newLink, readPeople, suspend, type PeopleRead } from "./people/reads.ts";
import { keepSlip, useHr } from "./store.ts";
import { People } from "../People.tsx";

function noteCounts(read: PeopleRead): void {
  const now = useHr.getState().people;
  if (now?.count !== read.people.length || now.places !== read.org.locations.length) queueMicrotask(() => useHr.setState({ people: { count: read.people.length, places: read.org.locations.length } }));
}

/** "E-mail" or "Sign-in name", with where the account stands under it. */
function signsIn(t: DeskT, fmt: ReturnType<typeof useFmt>, p: HrPerson): Cell {
  const how = p.email !== null ? t("people.signs.email") : t("people.signs.name");
  const state = p.access === null ? null : t(ACCESS_KEY[p.access.state]);
  const link = p.access?.linkLive === true && p.access.linkExpiresAt !== null ? t("people.linkLive", { when: fmt.dayTime(p.access.linkExpiresAt) }) : null;
  return { text: how, sub: [state, link].filter((one) => one !== null).join(" · ") || undefined };
}

export function HrPeople() {
  const t = useDeskT();
  const fmt = useFmt();
  const read = useRead((door) => readPeople(door), []);
  const [tab, setTab] = useState<"list" | "org">("list");
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [open, setOpen] = useState<string | null>(null);

  if (read.state === "loading") return <Page wide main={<Skeleton height={320} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const { people, org } = read.value;
  noteCounts(read.value);
  const list = filtered(people, filter);
  const person = open === null ? null : (people.find((p) => p.id === open) ?? null);
  const tabs = (
    <Seg
      label={t("people.view")}
      options={[
        { label: t("people.view.everyone"), on: tab === "list", onClick: () => setTab("list") },
        { label: t("people.view.org"), on: tab === "org", onClick: () => setTab("org") },
      ]}
    />
  );
  const choose = (key: keyof Filter) => (value: string) => setFilter({ ...filter, [key]: value });
  const all: [string, string] = [ALL, t("people.f.all")];

  const main =
    tab === "org" ? (
      <Card label={t("people.view.org")}>
        {tabs}
        <Rows>
          {orgTree(people).map(({ person: p, depth, reports }) => (
            <Row
              key={p.id}
              compact
              indent={Math.min(depth, 4) * 24}
              person={{ name: p.name, tint: p.tint }}
              title={<Latin>{p.name}</Latin>}
              meta={[p.position, p.location].filter((one) => one !== null).join(" · ")}
              chips={reports > 0 ? <MonoChip>{t("people.reports", {}, reports)}</MonoChip> : undefined}
              onClick={() => setOpen(p.id)}
            />
          ))}
        </Rows>
      </Card>
    ) : (
      <>
        <Card label={t("people.view")}>
          <div className="pd-x-filters">
            <div className="pd-x-filters-seg">{tabs}</div>
            <Field id="pd-pp-team" kind="select" label={t("people.f.team")} value={filter.team} onChange={choose("team")} options={[all, ...org.departments.map((d) => [String(d.id), String(d["name"] ?? "")] as [string, string])]} />
            <Field id="pd-pp-place" kind="select" label={t("people.f.place")} value={filter.place} onChange={choose("place")} options={[all, ...org.locations.map((l) => [String(l.id), String(l["name"] ?? "")] as [string, string])]} />
            <Field id="pd-pp-status" kind="select" label={t("people.f.status")} value={filter.status} onChange={choose("status")} options={[all, ...(["active", "joining", "leaving", "left"] as const).map((s) => [s, t(STATUS_KEY[s])] as [string, string])]} />
          </div>
        </Card>
        <Card title={t("people.hr.count", { shown: list.length }, people.length)}>
          {list.length === 0 ? (
            <p className="pd-x-p pd-x-p--muted">{t("people.hr.none")}</p>
          ) : (
            <>
              <div className="pd-x-only-phone">
                <Rows>
                  {list.map((p) => (
                    <Row
                      key={p.id}
                      person={{ name: p.name, tint: p.tint }}
                      title={<Latin>{p.name}</Latin>}
                      meta={[p.position, p.location].filter((one) => one !== null).join(" · ")}
                      chips={p.status !== null && p.status !== "active" ? <Pill tone={STATUS_TONE[p.status]}>{t(STATUS_KEY[p.status])}</Pill> : undefined}
                      onClick={() => setOpen(p.id)}
                    />
                  ))}
                </Rows>
              </div>
              <div className="pd-x-only-desk">
                <Table
                  minWidth={860}
                  caption={t("people.hr.title")}
                  cols={[t("people.col.name"), t("people.col.team"), t("people.col.place"), t("people.col.manager"), t("people.col.status"), t("people.col.signsIn"), ""]}
                  rows={list.map((p) => ({
                    key: p.id,
                    cells: [
                      { text: <Latin>{p.name}</Latin>, bold: true, sub: p.position ?? undefined, person: { name: p.name, tint: p.tint } },
                      { text: p.department ?? "—" },
                      { text: p.location ?? "—" },
                      { text: p.manager === null ? "—" : <Latin>{p.manager}</Latin> },
                      p.status === null ? { text: "—" } : { text: t(STATUS_KEY[p.status]), ...(p.status === "active" ? { tone: "neutral" as const } : { tone: STATUS_TONE[p.status] }) },
                      signsIn(t, fmt, p),
                      { text: "", btn: t("people.open"), onBtn: () => setOpen(p.id), end: true },
                    ],
                  }))}
                />
              </div>
            </>
          )}
        </Card>
      </>
    );

  return (
    <>
      <Page wide main={main} />
      {person !== null && <SignInSheet person={person} onClose={() => setOpen(null)} onChanged={read.reload} />}
    </>
  );
}

/** The top line under People's title (comp 1169): from the screen's own read, once it has one. */
export function PeopleSub() {
  const t = useDeskT();
  const read = useHr((s) => s.people);
  if (read === null) return null;
  return <>{t("people.sub", { places: t("people.places", {}, read.places) }, read.count)}</>;
}

/** Where one person's account stands, and the door's moves for it. */
function SignInSheet({ person, onClose, onChanged }: { person: HrPerson; onClose: () => void; onChanged: () => void }) {
  const t = useDeskT();
  const fmt = useFmt();
  const { busy, run } = useRun();
  const [name, setName] = useState(() => person.access?.signInName ?? suggestSignInName(person.first, person.name.split(/\s+/).slice(1).join(" ")));
  const [confirming, setConfirming] = useState(false);
  const [refusal, setRefusal] = useState<string | null>(null);
  const access = person.access;
  const why = whyKey(access?.why);
  const byMail = person.email !== null;
  const titleId = `pd-si-${person.id}`;

  const handed = (slip: Parameters<typeof slipOf>[2], signInName: string | null) => {
    const card = slipOf({ id: person.id, name: person.name }, signInName, slip);
    if (card !== null) keepSlip(card);
    return card !== null;
  };

  const invite = () =>
    void run(async (d) => {
      const result = await invitePerson(d, person, byMail ? null : name.trim());
      const added = addedOf(result);
      if (added.kind === "refused") {
        setRefusal(added.suggestion === null ? t(added.reason) : t("people.refused.nameTakenTry", { name: added.suggestion }));
        return;
      }
      if (added.kind === "confirm-sent") toast(t("people.done.confirm", { first: person.first }));
      else if (handed(result, byMail ? null : name.trim())) {
        toast(t("people.done.slip", { first: person.first }));
        go("slips");
      } else toast(t("people.done.invited", { first: person.first }));
      onChanged();
      onClose();
    });

  const link = (deliver: "mail" | "slip") =>
    void run(async (d) => {
      const out = await newLink(d, person, deliver);
      if (!out.ok) {
        setRefusal(t(actReasonKey(out.refusal.reason)));
        return;
      }
      if (handed(out.value, access?.signInName ?? null)) {
        toast(t("people.done.slip", { first: person.first }));
        go("slips");
      } else toast(t("people.done.mailedLink", { first: person.first }));
      onChanged();
      onClose();
    });

  const stop = () =>
    void run(async (d) => {
      const out = await suspend(d, person);
      if (!out.ok) {
        setRefusal(t(actReasonKey(out.refusal.reason)));
        setConfirming(false);
        return;
      }
      toast(t("people.done.suspended", { first: person.first }));
      onChanged();
      onClose();
    });

  return (
    <Sheet labelledBy={titleId} onClose={onClose} alert={confirming}>
      <Card
        title={
          <span id={titleId}>
            <Latin>{person.name}</Latin>
          </span>
        }
        sub={t("people.sheet.sub")}
        icon="key-round"
        onClose={onClose}
        tone="flat"
      >
        <KV
          min={170}
          items={[
            [t("people.col.signsIn"), byMail ? <Latin>{person.email}</Latin> : access?.signInName !== null && access?.signInName !== undefined ? <bdi dir="ltr">{access.signInName}</bdi> : t("people.signs.name"), !byMail],
            [t("people.sheet.account"), access === null ? "—" : t(ACCESS_KEY[access.state])],
            [t("people.sheet.link"), access?.linkLive === true && access.linkExpiresAt !== null ? t("people.sheet.linkUntil", { when: fmt.dayTime(access.linkExpiresAt) }) : t("people.sheet.noLink")],
          ]}
        />
        {refusal !== null && (
          <Banner tone="danger" icon="circle-alert" role="alert">
            {refusal}
          </Banner>
        )}
        {confirming ? (
          <>
            <Banner tone="warn" icon="triangle-alert" title={t("people.suspend.title", { name: person.name })}>
              {t("people.suspend.body")}
            </Banner>
            <Btns layout="end">
              <Btn onClick={() => setConfirming(false)}>{t("hr.cancel")}</Btn>
              <Btn kind="dangerPri" icon="user-x" busy={busy} onClick={stop}>
                {t("people.suspend.now")}
              </Btn>
            </Btns>
          </>
        ) : access?.state === "sample" ? (
          <p className="pd-x-p pd-x-p--muted">{t("people.why.sample")}</p>
        ) : access?.state === "ended" ? (
          <>
            <p className="pd-x-p pd-x-p--muted">{t(person.status === "left" ? "people.why.ended" : "people.why.endedNotLeft")}</p>
            <Btns layout="end">
              {person.status === "left" ? (
                <Btn kind="pri" icon="archive-restore" onClick={() => (useHr.setState({ bringBack: person.id }), onClose(), go("addperson"))}>
                  {t("add.bringBack")}
                </Btn>
              ) : (
                <Btn icon="door-open" onClick={() => (useHr.setState({ leaving: person.id }), onClose(), go("leaving"))}>
                  {t("leaving.title")}
                </Btn>
              )}
            </Btns>
          </>
        ) : access === null || access.state === "none" ? (
          <>
            {why !== null && access?.why !== "NO_ACCOUNT" && <p className="pd-x-p pd-x-p--muted">{t(why)}</p>}
            {!byMail && <Field id={`pd-si-name-${person.id}`} label={t("add.signIn")} req hint={t("add.signInHint")} value={name} onChange={setName} dir="ltr" placeholder="first.last" />}
            <Btns layout="end">
              <Btn kind="pri" icon={byMail ? "mail" : "printer"} busy={busy} disabled={!byMail && name.trim() === ""} onClick={invite}>
                {byMail ? t("people.invite.mail") : t("people.invite.slip")}
              </Btn>
            </Btns>
          </>
        ) : (
          <>
            {!access.mayIssue && why !== null && <p className="pd-x-p pd-x-p--muted">{t(why)}</p>}
            {access.mayIssue && access.state === "active" && <p className="pd-x-p pd-x-p--small">{t("people.link.warn", { first: person.first })}</p>}
            <Btns layout="end">
              {access.state !== "suspended" && (
                <Btn kind="danger" icon="user-x" onClick={() => setConfirming(true)}>
                  {t("people.suspend")}
                </Btn>
              )}
              {access.mayIssue && byMail && (
                <Btn icon="mail" busy={busy} onClick={() => link("mail")}>
                  {t("people.link.mail")}
                </Btn>
              )}
              {access.mayIssue && (
                <Btn kind={byMail ? "sec" : "pri"} icon="printer" busy={busy} onClick={() => link("slip")}>
                  {t("people.link.slip")}
                </Btn>
              )}
            </Btns>
          </>
        )}
        {!confirming && person.status !== "left" && access?.state !== "ended" && (
          <Btns layout="end">
            <Btn icon="door-open" onClick={() => (useHr.setState({ leaving: person.id }), onClose(), go("leaving"))}>
              {t("leaving.title")}
            </Btn>
          </Btns>
        )}
      </Card>
    </Sheet>
  );
}

/** The People screen: HR's list, or the directory for everyone else (T05's, still to come). */
/** People: HR's list for HR (comp D18), the colleagues' directory for everyone else (E35). */
export function PeopleScreen() {
  const { door } = useEnv();
  const hr = useMemo(() => door.who().roles.includes("hr") && door.hr !== undefined, [door]);
  return hr ? <HrPeople /> : <People />;
}
