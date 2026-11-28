/**
 * Add a person (comp D22, 1234-1255): past employees first, with Bring back;
 * then someone new, with what a person needs to be complete (P2a-F28): first
 * day, position, place, manager and work pattern.
 *
 * One tree create makes the directory row, the employment, the first terms
 * and an empty private row. The invitation follows; the server picks the role
 * from the first day (D30). Someone with no company mailbox gets a slip to
 * print (D23).
 */
import { useEffect, useState } from "react";

import { useEnv, useRead, useRun } from "../../env.tsx";
import { useFmt, useZone } from "../../format.ts";
import { useDeskT, type DeskKey } from "../../i18n/index.ts";
import { go, toast } from "../../store.ts";
import { dayIn } from "../../time.ts";
import { Latin, Skeleton } from "../../ui.tsx";
import { Banner, Btn, Btns, Card, Field, KV, Page, Row, Rows, Switch } from "../../hr/parts.tsx";
import { CantReach } from "../Status.tsx";
import { addedOf, EMPTY_PERSON, leadOf, missingOf, slipOf, suggestSignInName, type HrPerson, type NewPerson, type NewPersonField } from "./people/model.ts";
import { addPerson, pastMatches, readPeople } from "./people/reads.ts";
import { keepSlip, useHr } from "./store.ts";

const ERRORS: Record<NewPersonField, DeskKey> = {
  first: "add.firstErr",
  last: "add.lastErr",
  email: "add.emailErr",
  signInName: "add.signInErr",
  start: "add.startErr",
  positionId: "add.positionErr",
  locationId: "add.locationErr",
  patternId: "add.patternErr",
};

export function AddPerson() {
  const t = useDeskT();
  const fmt = useFmt();
  const zone = useZone();
  const { door } = useEnv();
  const { busy, run } = useRun();
  const read = useRead((d) => readPeople(d), []);
  const [query, setQuery] = useState("");
  const [p, setP] = useState<NewPerson>(EMPTY_PERSON);
  const [nameTouched, setNameTouched] = useState(false);
  const [tried, setTried] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [back, setBack] = useState<HrPerson | null>(null);
  const [backDay, setBackDay] = useState("");
  const [backPlace, setBackPlace] = useState("");
  const [backPattern, setBackPattern] = useState("");
  /** The sign-in name of someone with no mailbox: the one they had, so they come back on the same account. */
  const [backName, setBackName] = useState("");
  const [backTried, setBackTried] = useState(false);
  const openBack = (h: HrPerson) => {
    setBack(h);
    // Their last account's sign-in name, from the door once their access has ended (S38 c).
    setBackName(h.access?.signInName ?? suggestSignInName(h.first, h.name.split(/\s+/).slice(1).join(" ")));
    setBackDay("");
    setBackTried(false);
  };
  // People's sheet sends someone whose access has ended straight to Bring back.
  const asked = useHr((s) => s.bringBack);
  const people0 = read.state === "ready" ? read.value.people : null;
  useEffect(() => {
    if (asked === null || people0 === null) return;
    useHr.setState({ bringBack: null });
    const h = people0.find((one) => one.id === asked && one.status === "left");
    if (h !== undefined) openBack(h);
  }, [asked, people0]);

  if (read.state === "loading") return <Page main={<Skeleton height={420} />} />;
  if (read.state === "failed") return <CantReach onRetry={read.reload} />;
  const { people, org } = read.value;
  const today = dayIn(door.now(), zone);
  const hits = pastMatches(people, query);
  const missing = tried ? missingOf(p) : [];
  const err = (field: NewPersonField) => (missing.includes(field) ? t(ERRORS[field]) : undefined);
  const choose = (rows: readonly { id: unknown; name?: unknown }[]) => [["", t("add.choose")] as [string, string], ...rows.map((r) => [String(r.id), String((r as Record<string, unknown>)["name"] ?? "")] as [string, string])];
  const set = <K extends keyof NewPerson>(key: K, value: NewPerson[K]) => {
    setProblem(null);
    setP((was) => {
      const next = { ...was, [key]: value };
      if (!nameTouched && (key === "first" || key === "last")) next.signInName = suggestSignInName(next.first, next.last);
      // A position's team lead is offered as the manager, until HR picks one of their own.
      if (key === "positionId" && (was.managerId === "" || was.managerId === leadOf(was.positionId, org, people))) next.managerId = leadOf(String(value), org, people);
      return next;
    });
  };

  const done = (person: NewPerson, out: Awaited<ReturnType<typeof addPerson>>, said?: string) => {
    if (!out.ok && out.stage === "create") {
      setProblem(t(out.code === "VALIDATION_FAILED" ? "add.createRefused" : "add.createFailed", { first: person.first.trim() }));
      return;
    }
    const added = addedOf(out.ok ? out.invite : out.invite);
    const first = person.first.trim();
    setP(EMPTY_PERSON);
    setNameTouched(false);
    setTried(false);
    read.reload();
    if (added.kind === "refused") {
      setProblem(t("add.doneInviteFailed", { first, why: added.suggestion === null ? t(added.reason) : t("people.refused.nameTakenTry", { name: added.suggestion }) }));
      return;
    }
    const slip = slipOf({ id: out.row.id, name: `${person.first.trim()} ${person.last.trim()}` }, person.noMailbox ? person.signInName.trim() : null, out.invite);
    if (slip !== null) {
      keepSlip(slip);
      toast(t("add.doneSlip", { first }));
      go("slips");
      return;
    }
    toast(added.kind === "confirm-sent" ? t("people.done.confirm", { first }) : (said ?? t("add.done", { first })));
  };

  const add = () => {
    setTried(true);
    if (missingOf(p).length > 0) return;
    void run(async (d) => done(p, await addPerson(d, p, org, today)));
  };

  const bringBack = () => {
    if (back === null) return;
    setBackTried(true);
    if (backDay === "" || backDay <= (back.leftOn ?? "") || (back.email === null && backName.trim() === "")) return;
    const [first, ...rest] = back.name.split(/\s+/);
    const person: NewPerson = {
      ...EMPTY_PERSON,
      first: back.first !== "" ? back.first : (first ?? back.name),
      last: rest.join(" "),
      noMailbox: back.email === null,
      email: back.email ?? "",
      signInName: back.email === null ? backName.trim() : "",
      start: backDay,
      positionId: back.positionId ?? "",
      locationId: backPlace !== "" ? backPlace : (back.locationId ?? ""),
      managerId: back.managerId ?? "",
      patternId: backPattern,
    };
    void run(async (d) => {
      // The address is the account's: the rehire moves it from the row they last held to the new one (S27 b).
      const out = await addPerson(d, person, org, today, back.id);
      if (out.ok || out.stage === "invite") setBack(null);
      done(person, out, t("add.back.done", { first: person.first, date: fmt.day(backDay) }));
    });
  };

  const backCard =
    back === null ? null : (
      <Card title={t("add.back.title", { name: back.name })} sub={t("add.back.sub")} icon="archive-restore" onClose={() => setBack(null)}>
        <KV
          items={[
            [t("add.back.last"), back.leftOn === null ? "—" : fmt.date(back.leftOn), true],
            [t("add.back.first"), backDay === "" ? t("add.back.notChosen") : fmt.date(backDay), backDay !== ""],
          ]}
        />
        <Field
          id="pd-bk-day"
          type="date"
          label={t("add.back.first")}
          req
          value={backDay}
          onChange={setBackDay}
          error={backTried && backDay === "" ? t("add.back.firstErr") : backTried && back.leftOn !== null && backDay <= back.leftOn ? t("add.back.after", { date: fmt.day(back.leftOn) }) : undefined}
        />
        {back.email === null && (
          <Field id="pd-bk-n" label={t("add.signIn")} req dir="ltr" hint={t("add.back.signInHint")} value={backName} onChange={setBackName} error={backTried && backName.trim() === "" ? t("add.back.signInErr") : undefined} />
        )}
        <Field id="pd-bk-l" kind="select" label={t("add.location")} value={backPlace !== "" ? backPlace : (back.locationId ?? "")} onChange={setBackPlace} options={choose(org.locations)} />
        <Field id="pd-bk-p" kind="select" label={t("add.pattern")} req value={backPattern} onChange={setBackPattern} options={choose(org.patterns)} error={backTried && backPattern === "" ? t("add.patternErr") : undefined} />
        <Btns layout="end">
          <Btn onClick={() => setBack(null)}>{t("hr.cancel")}</Btn>
          <Btn kind="pri" busy={busy} disabled={backPattern === ""} onClick={bringBack}>
            {t("add.bringBack")}
          </Btn>
        </Btns>
      </Card>
    );

  return (
    <Page
      main={
        <>
          <Card title={t("add.find")}>
            <Field id="pd-ad-q" label={t("add.name")} value={query} onChange={setQuery} />
            {hits.length > 0 ? (
              <Rows>
                {hits.map((h) => (
                  <Row
                    key={h.id}
                    person={{ name: h.name, tint: h.tint }}
                    title={<Latin>{h.name}</Latin>}
                    meta={h.leftOn === null ? (h.position ?? undefined) : t("add.lastDay", { position: h.position ?? "", date: fmt.day(h.leftOn) })}
                    btn={t("add.bringBack")}
                    onBtn={() => openBack(h)}
                  />
                ))}
              </Rows>
            ) : (
              <p className="pd-x-p pd-x-p--small">{t("add.noPast")}</p>
            )}
          </Card>
          {backCard}
          <Card title={t("add.new")}>
            <Field id="pd-ad-f" label={t("add.first")} req value={p.first} onChange={(v) => set("first", v)} error={err("first")} />
            <Field id="pd-ad-l" label={t("add.last")} req value={p.last} onChange={(v) => set("last", v)} error={err("last")} />
            <Switch id="pd-ad-nm" label={t("add.noMail")} sub={t("add.noMailSub")} on={p.noMailbox} onToggle={() => set("noMailbox", !p.noMailbox)} />
            {p.noMailbox ? (
              <Field
                id="pd-ad-s"
                label={t("add.signIn")}
                req
                hint={t("add.signInHint")}
                value={p.signInName}
                dir="ltr"
                placeholder="first.last"
                onChange={(v) => {
                  setNameTouched(true);
                  set("signInName", v);
                }}
                error={err("signInName")}
              />
            ) : (
              <Field id="pd-ad-e" label={t("add.email")} req type="email" inputMode="email" dir="ltr" value={p.email} onChange={(v) => set("email", v)} error={err("email")} />
            )}
            <Field id="pd-ad-d" label={t("add.start")} req type="date" value={p.start} onChange={(v) => set("start", v)} error={err("start")} hint={p.start !== "" && p.start > today ? t("add.startLater") : undefined} />
            <Field id="pd-ad-p" kind="select" label={t("add.position")} req value={p.positionId} onChange={(v) => set("positionId", v)} options={choose(org.positions)} error={err("positionId")} />
            <Field id="pd-ad-loc" kind="select" label={t("add.location")} req value={p.locationId} onChange={(v) => set("locationId", v)} options={choose(org.locations)} error={err("locationId")} />
            <Field
              id="pd-ad-m"
              kind="select"
              label={t("add.manager")}
              value={p.managerId}
              onChange={(v) => set("managerId", v)}
              options={[["", t("add.noManager")], ...people.filter((one) => one.status !== "left").map((one) => [one.id, one.name] as [string, string])]}
            />
            <Field id="pd-ad-w" kind="select" label={t("add.pattern")} req value={p.patternId} onChange={(v) => set("patternId", v)} options={choose(org.patterns)} error={err("patternId")} />
            {problem !== null && (
              <Banner tone="danger" icon="circle-alert" role="alert">
                {problem}
              </Banner>
            )}
            <Btns layout="end">
              <Btn kind="pri" icon={p.noMailbox ? "printer" : "user-plus"} busy={busy} onClick={add}>
                {p.noMailbox ? t("add.buttonSlip") : t("add.button")}
              </Btn>
            </Btns>
          </Card>
        </>
      }
    />
  );
}
