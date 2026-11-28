/**
 * Foundry's sample: the one source of `seeds/hr.sample.json`.
 *
 * The world is `foundry-sample.json`, written by the plan's generator with
 * `figures.md`: every figure is read from it, none is typed again. This module
 * only turns its neutral rows into the sample format.
 *
 * Dates are literal (D38, AP-13). Foundry's truth is tied to the calendar year,
 * so the rows stay as they stood on Tuesday 17 November 2026, and the `leave`
 * word's `sampleAsOf` reads a sample person's figures as of that day.
 *
 * A sample row writes what a person typed and the moments a stamp would have
 * written, because Adminium stamps no history. Every copy, rollup and formula
 * is Adminium's. "Taken" is never stored: it is worked out at read (LV8).
 */
import { readFileSync } from "node:fs";

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
type Row = Record<string, unknown>;
export interface SampleTable {
  ref: string;
  rows: Row[];
}
export interface World {
  now: { iso: string };
  locations: Doc[];
  departments: Doc[];
  positions: Doc[];
  patterns: Doc[];
  people: Doc[];
  private: Record<string, Doc>;
  groups: Doc[];
  types: Doc[];
  policies: Doc[];
  days: Record<string, Doc[]>;
  requests: Doc[];
  leaveDays: Doc[];
  lots: Doc[];
  entries: Doc[];
  balances: Doc[];
  covers: Doc[];
  limits: Doc[];
  blocked: Doc[];
  notices: Doc[];
  checklists: Doc[];
  documents: Doc[];
  handbook: Doc[];
}

export const WORLD = JSON.parse(readFileSync(new URL("./foundry-sample.json", import.meta.url), "utf8")) as World;
const TODAY = WORLD.now.iso;

const ref = (label: string) => ({ "@ref": label });
const who = (id: string | null | undefined) => (id ? { "@person": id } : null);
const person = (id: string) => ref(`person:${id}`);
const type = (id: string) => ref(`type:${id}`);
const request = (code: string) => ref(`request:${code}`);

function lastSunday(year: number, month: number): number {
  const last = new Date(Date.UTC(year, month + 1, 0));
  return last.getUTCDate() - last.getUTCDay();
}

/** A Sheffield wall time as the moment it was. British Summer Time runs between 01:00 UTC on two last Sundays. */
export function londonToUtc(wall: string): string {
  const [day = "", time = "00:00"] = wall.split("T");
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  const [hour = 0, minute = 0] = time.split(":").map(Number);
  const asUtc = Date.UTC(y, m - 1, d, hour, minute);
  const inSummer = asUtc - 3_600_000;
  const summer = inSummer >= Date.UTC(y, 2, lastSunday(y, 2), 1) && inSummer < Date.UTC(y, 9, lastSunday(y, 9), 1);
  return new Date(summer ? inSummer : asUtc).toISOString();
}
const moment = (wall: string | null | undefined) => (wall ? londonToUtc(wall) : null);
const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

/** The stored state: `taken` is worked out at read, the HR step is a step, and a change is a proposal on an approved row. */
export function storedStatus(r: Doc): string {
  if (r["state"] === "hr") return "pending";
  if (r["state"] === "change") return "approved";
  if (r["state"] !== "taken") return r["state"] as string;
  const first = (r["events"] as Doc[])[0]?.["kind"];
  return first === "reported" ? "closed" : first === "recorded" ? "recorded" : "approved";
}

const PRESETS: Record<string, string> = { england: "england-wales", germany: "germany" };
/** A group's days a year as its preset reads them (S44): the allowance with the public holidays a full timer has on top (England's 25 + 8), in whole days. */
const daysPerYear = (g: Doc): number => ((g["annualDays"] as number) + ((g["publicHolidays"] as number | undefined) ?? 0)) / 1000;
const LANGUAGE: Record<string, string> = { england: "en-US", germany: "de-DE" };
/**
 * Each request event's state after it, as the engine writes `to_state` (the row's status once the verb has run). A change
 * or a give-up asked leaves the request approved until it is decided (S23); only a give-up approved cancels it.
 */
export const TO_STATE: Readonly<Record<string, string>> = {
  asked: "pending", approved: "approved", declined: "declined", cancelled: "cancelled", withdrawn: "withdrawn", reported: "reported", recorded: "recorded",
  "change-asked": "approved", "cancel-asked": "approved", "cancel-approved": "cancelled", "cancel-declined": "approved",
  // HR's runs (S33): a leaver's request after the last day is closed, a change asked past it is closed on an approved row,
  // and leave agreed before go-live is brought over approved.
  "leaving-closed": "closed", "leaving-change-closed": "approved", "brought-over": "approved",
};
/** The events whose `to_state` is the row's own: a leaving cuts a request to the last day and keeps its state, and its undo puts back the state it had. */
export const AS_IT_WAS: readonly string[] = ["leaving-ended", "leaving-undone"];

function eventData(e: Doc): Row | null {
  const { at: _at, kind: _kind, by: _by, askedBy, ...rest } = e;
  const data: Row = { ...rest, ...(askedBy === undefined ? {} : { askedBy: who(askedBy as string) }) };
  return Object.keys(data).length === 0 ? null : data;
}

function setupTables(w: World): SampleTable[] {
  const positionOf = (name: string) => w.positions.find((x) => x["name"] === name)!["id"] as string;
  return [
    // Each group names its days a year (S44), as a company that has confirmed its rules: England and Wales with its 8 bank holidays (33), Germany 28.
    { ref: "policy_groups", rows: w.groups.map((g) => ({ "@label": `group:${g["id"]}`, name: g["name"], preset: PRESETS[g["id"]], days_per_year: daysPerYear(g), carry_rule: g["carry"]["rule"], part_time_rule: g["partTimeRule"], holiday_rule: g["holidays"], rounding: g["rounding"] })) },
    { ref: "leave_types", rows: w.types.map((t) => ({ "@label": `type:${t["id"]}`, code: t["id"], name: t["name"], short_name: t["short"], icon: t["icon"], color: t["color"], kind: t["kind"], visibility: t["visibility"], needs_approval: !["sick", "parental"].includes(t["id"]), asks_reason: t["reasonField"] })) },
    { ref: "leave_policies", rows: w.policies.map((p) => ({ policy_group_id: ref(`group:${p["group"]}`), version: p["version"], valid_from: p["from"], threshold_days: p["thresholdDays"], min_notice_days: p["minNoticeDays"], grace_days: p["graceDays"], wait_days: p["waitDays"], summary: p["summary"] })) },
    { ref: "departments", rows: w.departments.map((d) => ({ "@label": `department:${d["id"]}`, name: d["name"], lead: who(d["lead"]) })) },
    { ref: "positions", rows: w.positions.map((p) => ({ "@label": `position:${p["id"]}`, name: p["name"], department_id: ref(`department:${p["department"]}`) })) },
    { ref: "locations", rows: w.locations.map((l) => ({ "@label": `location:${l["id"]}`, name: l["name"], kind: l["kind"], country: l["country"], region: l["region"], time_zone: l["zone"], policy_group_id: ref(`group:${l["group"]}`) })) },
    { ref: "work_patterns", rows: w.patterns.map((p) => ({ "@label": `pattern:${p["id"]}`, name: p["name"], share: p["share"], weeks: 1 })) },
    { ref: "pattern_days", rows: w.patterns.flatMap((p) => (p["days"] as string[]).map((weekday) => ({ pattern_id: ref(`pattern:${p["id"]}`), week: 1, weekday, hours: p["hoursPerDay"] }))) },
    {
      ref: "employees",
      rows: w.people.map((p) => ({
        "@label": `person:${p["id"]}`,
        name: p["name"],
        preferred_name: p["first"],
        work_email: p["email"],
        position_id: ref(`position:${positionOf(p["role"])}`),
        location_id: ref(`location:${p["loc"]}`),
        manager_id: p["mgr"] ? person(p["mgr"]) : null,
        listed: p["listed"],
        staff_ref: p["signIn"],
        tint: p["tint"],
        language: LANGUAGE[p["group"]],
        user_id: who(p["id"]),
        manager_since: p["mgrSince"],
        // A leaver's last day, as an applied leaving leaves it (S41): the figures and the year close read it.
        left_on: p["leftOn"] ?? null,
      })),
    },
    {
      ref: "employment",
      rows: w.people.map((p) => {
        const welcomed = (p["started"] as string) <= TODAY;
        return { employee_id: person(p["id"]), start_date: p["started"], status: p["status"], welcomed, welcomed_at: welcomed ? moment(`${p["started"]}T09:00`) : null };
      }),
    },
    {
      ref: "leaving_cases",
      rows: w.people.filter((p) => p["lastDay"]).map((p) => ({
        employee_id: person(p["id"]),
        last_day: p["lastDay"],
        reason: w.checklists.find((c) => c["person"] === p["id"] && c["kind"] === "leaving")?.["reason"] ?? null,
        access_ends_at: moment(`${p["lastDay"]}T23:59`),
        state: "announced",
      })),
    },
    {
      ref: "employee_private",
      rows: w.people.map((p) => {
        const x = w.private[p["id"]]!;
        return { employee_id: person(p["id"]), birth_date: x["birthDate"], phone: x["phone"], personal_email: x["personalEmail"], home_address: x["homeAddress"], emergency_relation: x["emergencyContact"]["relation"], emergency_phone: x["emergencyContact"]["phone"] };
      }),
    },
    {
      ref: "employment_terms",
      rows: w.people.flatMap((p) => (p["terms"] as Doc[]).map((t) => ({ employee_id: person(p["id"]), valid_from: t["from"], valid_to: t["to"], pattern_id: ref(`pattern:${t["pattern"]}`), share: t["share"], location_id: ref(`location:${p["loc"]}`) }))),
    },
  ];
}

function leaveTables(w: World): SampleTable[] {
  const byCode = new Map(w.requests.map((r) => [r["code"] as string, r]));
  const balanceKey = (p: string, t: string, y: number) => `balance:${p}:${t}:${String(y)}`;
  const balances = new Set(w.balances.map((b) => balanceKey(b["person"], b["type"], b["year"])));
  return [
    {
      ref: "leave_requests",
      rows: w.requests.map((r) => {
        const status = storedStatus(r);
        const events = r["events"] as Doc[];
        const change = r["change"] as Doc | undefined;
        return {
          "@label": `request:${r["code"]}`,
          number: Number((r["code"] as string).slice(3)),
          employee_id: person(r["person"]),
          leave_type_id: type(r["type"]),
          first_day: r["from"],
          last_day: r["to"],
          first_part: r["firstPart"],
          last_part: r["lastPart"],
          status,
          step: status === "pending" ? r["step"] : null,
          units: r["units"],
          units_frozen: status === "approved" ? r["units"] : null,
          proposal_first_day: change?.["from"] ?? null,
          proposal_last_day: change?.["to"] ?? null,
          proposal_first_part: change ? "full" : null,
          proposal_last_part: change ? "full" : null,
          asked_at: moment(r["asked"]),
          updated_at: moment(events[events.length - 1]?.["at"] ?? r["asked"]),
        };
      }),
    },
    { ref: "request_notes", rows: w.requests.filter((r) => r["note"]).map((r) => ({ request_id: request(r["code"]), body: r["note"], at: moment(r["asked"]) })) },
    {
      ref: "request_events",
      rows: w.requests.flatMap((r) => (r["events"] as Doc[]).map((e) => ({ request_id: request(r["code"]), kind: e["kind"], by_user_id: who(e["by"]), to_state: TO_STATE[e["kind"]] ?? null, data: eventData(e), at: moment(e["at"]) }))),
    },
    // One notice, so that "read" has a sample person's row to refuse.
    (() => {
      const r = w.requests.find((x) => x["story"] === "maya")!;
      const told = (r["events"] as Doc[]).at(-1)!;
      return { ref: "notices", rows: [{ employee_id: person("maya"), kind: "decided", request_id: request(r["code"]), reason: "yours", post_key: `sample:decided:${String(r["code"])}:maya`, at: moment(told["at"]) }] };
    })(),
    {
      ref: "leave_days",
      rows: w.leaveDays.map((d, i) => ({
        "@label": `day:${String(i)}`,
        request_id: d["request"] ? request(d["request"]) : null,
        employee_id: person(d["person"]),
        leave_type_id: type(d["type"]),
        day: d["day"],
        part: d["part"],
        units: d["units"],
        live: d["live"] ? 1 : null,
        state: d["state"] === "pending" || d["state"] === "displaced" ? d["state"] : "approved",
        // LV1: a displaced day is back once HR has confirmed the sickness.
        returned_at: d["state"] === "displaced" ? moment(byCode.get(d["request"])?.["returnedAt"]) : null,
        kind: d["request"] ? "leave" : "holiday",
      })),
    },
    {
      ref: "leave_balances",
      rows: w.balances.map((b) => ({ "@label": balanceKey(b["person"], b["type"], b["year"]), employee_id: person(b["person"]), leave_type_id: type(b["type"]), year: b["year"], granted: b["granted"], carried: b["carried"], lapsed: b["lapsed"], pending: b["pending"], left: b["left"] })),
    },
    {
      ref: "leave_lots",
      rows: w.lots.map((l) => {
        const balance = balanceKey(l["person"], l["type"], l["year"]);
        return {
          "@label": `lot:${l["id"]}`,
          employee_id: person(l["person"]),
          leave_type_id: type(l["type"]),
          balance_id: balances.has(balance) ? ref(balance) : null,
          tier: l["tier"],
          source_year: l["year"],
          usable_from: l["usableFrom"],
          expires_on: l["expiresOn"],
          state: l["expiresOn"] && (l["expiresOn"] as string) < TODAY ? "sealed" : "open",
          amount: l["amount"],
          post_key: l["postKey"],
        };
      }),
    },
    // What each day charges: the charge, not the day row, is what a lot's `used` adds up (LV1).
    { ref: "leave_day_lots", rows: w.leaveDays.flatMap((d, i) => (d["lot"] ? [{ day_id: ref(`day:${String(i)}`), lot_id: ref(`lot:${d["lot"]}`), units: d["units"] }] : [])) },
    {
      ref: "leave_entries",
      rows: w.entries.map((e) => ({
        lot_id: ref(`lot:${e["lot"]}`),
        employee_id: person(e["person"]),
        kind: e["kind"],
        in_units: Math.max(e["units"] as number, 0),
        out_units: Math.max(-(e["units"] as number), 0),
        reason: e["reason"],
        post_key: `${e["kind"]}:${e["lot"]}:${e["id"]}`,
        at: moment(`${e["on"]}T00:00`),
      })),
    },
    {
      ref: "sick_records",
      rows: w.requests.filter((r) => r["type"] === "sick").map((r) => ({ request_id: request(r["code"]), certificate_on: r["person"] === "bea" && r["from"] === "2026-07-08" ? "2026-07-13" : null })),
    },
    { ref: "days", rows: w.locations.flatMap((l) => (w.days[l["id"]] ?? []).map((d) => ({ location_id: ref(`location:${l["id"]}`), day: d["day"], name: d["name"], kind: d["kind"], source: d["source"] }))) },
    {
      ref: "calendar_years",
      rows: w.locations.flatMap((l) => (l["confirmed"] as number[]).map((year) => ({ location_id: ref(`location:${l["id"]}`), year, confirmed_by: who("priya"), confirmed_at: moment(`${String(year - 1)}-12-01T09:00`) }))),
    },
    { ref: "blocked_days", rows: w.blocked.map((b) => ({ department_id: ref(`department:${b["team"]}`), first_day: b["from"], last_day: b["to"], reason: b["why"] })) },
    { ref: "absence_limits", rows: w.limits.map((l) => ({ department_id: ref(`department:${l["team"]}`), first_day: l["from"], last_day: l["to"], places: l["places"], requests_close_on: l["requestsCloseOn"], rule: l["rule"] })) },
    { ref: "covers", rows: w.covers.map((c) => ({ for_user_id: who(c["for"]), cover_user_id: who(c["by"]), from_day: c["from"], to_day: c["to"] })) },
    // The e-mail each sent notice went out as, first, so the notice can name it: since S29 the relay's stamp is read
    // from this row through `outbox_id`, and a bounced one (Gethin's) has none. A sample row is never sent.
    {
      ref: "outbox",
      rows: w.notices
        .filter((n) => n["mail"])
        .map((n) => ({
          "@label": `mail:${String(n["id"])}`,
          kind: "leave-expiry",
          status: n["mail"]["status"],
          to_address: n["mail"]["to"],
          language: n["language"],
          employee_id: person(n["person"]),
          due_at: moment(n["sentAt"]),
          created_at: moment(n["sentAt"]),
          sent_at: moment(n["sentAt"]),
          relay_accepted_at: moment(n["mail"]["acceptedAt"]),
          body_override: n["text"],
          error: n["mail"]["error"],
        })),
    },
    {
      ref: "expiry_notices",
      rows: w.notices.map((n) => ({
        employee_id: person(n["person"]),
        leave_type_id: type("annual"),
        source_year: n["year"],
        kind: n["kind"],
        generation: 1,
        at_risk: n["atRisk"],
        carry_units: n["carryUnits"],
        carry_until: n["carryUntil"],
        text: n["text"],
        language: n["language"],
        outbox_id: n["mail"] ? ref(`mail:${String(n["id"])}`) : null,
        seen_at: moment(n["seenAt"]),
        sent_at: moment(n["sentAt"]),
        post_key: `${n["person"]}:annual:${String(n["year"])}:${n["kind"]}:1`,
      })),
    },
  ];
}

function recordTables(w: World): SampleTable[] {
  const templates: Record<string, { name: string; kind: string; from: string }> = {
    "chk-noa": { name: "Joining", kind: "joining", from: "template:joining" },
    "chk-callum": { name: "Leaving", kind: "leaving", from: "template:leaving" },
  };
  const list = (id: string) => w.checklists.find((c) => c["id"] === id)!;
  const reads = (v: Doc, handbookId: string) => {
    const readBy = v["readBy"] as string[];
    const waiting = (v["audience"] as number) > readBy.length ? w.people.filter((p) => (p["started"] as string) <= v["on"] && !readBy.includes(p["id"])).map((p) => p["id"] as string) : [];
    const label = ref(`version:${handbookId}:${String(v["v"])}`);
    return [
      ...readBy.map((id) => ({ version_id: label, employee_id: person(id), state: "read", read_at: moment((v["readAt"] as Record<string, string> | undefined)?.[id] ?? `${v["on"]}T10:00`), read_by: who(id) })),
      ...waiting.map((id) => ({ version_id: label, employee_id: person(id), state: "unread", read_at: null, read_by: null })),
    ];
  };
  return [
    { ref: "checklist_templates", rows: Object.values(templates).map((t) => ({ "@label": t.from, name: t.name, kind: t.kind })) },
    {
      ref: "template_tasks",
      rows: Object.entries(templates).flatMap(([id, t]) => {
        const c = list(id);
        return (c["tasks"] as Doc[]).map((x, position) => ({ template_id: ref(t.from), group_name: x["group"], title: x["label"], assignee_role: x["role"], position, offset_days: daysBetween(c["starts"], x["due"]), visible_offset_days: daysBetween(c["starts"], x["visibleFrom"]) }));
      }),
    },
    {
      ref: "checklists",
      rows: w.checklists.map((c) => ({
        "@label": `checklist:${c["id"]}`,
        employee_id: person(c["person"]),
        template_id: templates[c["id"]] ? ref(templates[c["id"]]!.from) : null,
        kind: c["kind"],
        anchor_date: c["starts"],
        buddy_id: c["buddy"] ? person(c["buddy"]) : null,
        announced: c["kind"] === "leaving" ? "yes" : "no",
      })),
    },
    {
      ref: "checklist_tasks",
      rows: w.checklists.flatMap((c) =>
        (c["tasks"] as Doc[]).map((x, position) => ({
          checklist_id: ref(`checklist:${c["id"]}`),
          group_name: x["group"],
          title: x["label"],
          position,
          assignee_id: person(x["assignee"]),
          offset_days: daysBetween(c["starts"], x["due"]),
          visible_offset_days: daysBetween(c["starts"], x["visibleFrom"]),
          due_on: x["due"],
          visible_from: x["visibleFrom"],
          visibility: (x["visibleFrom"] as string) <= TODAY ? "visible" : "hidden",
          done: x["done"],
          done_at: x["done"] ? moment(`${x["doneOn"]}T12:00`) : null,
          done_by: x["done"] ? who(x["doneBy"]) : null,
        })),
      ),
    },
    {
      ref: "documents",
      rows: w.documents.filter((d) => d["area"] !== "confidential").map((d) => ({ employee_id: person(d["person"]), title: d["title"], kind: d["kind"], added_on: d["added"], expires_on: d["expires"] })),
    },
    {
      ref: "confidential_documents",
      rows: w.documents.filter((d) => d["area"] === "confidential").map((d) => ({ employee_id: person(d["person"]), title: d["title"], kind: d["kind"], added_on: d["added"], expires_on: d["expires"] })),
    },
    { ref: "handbook", rows: w.handbook.map((h) => ({ "@label": `handbook:${h["id"]}`, slug: h["id"], title: h["title"] })) },
    {
      ref: "handbook_versions",
      rows: w.handbook.flatMap((h) => (h["versions"] as Doc[]).map((v) => ({ "@label": `version:${h["id"]}:${String(v["v"])}`, handbook_id: ref(`handbook:${h["id"]}`), version: v["v"], summary: v["summary"], state: "published", published_on: v["on"] }))),
    },
    { ref: "read_receipts", rows: w.handbook.flatMap((h) => (h["versions"] as Doc[]).flatMap((v) => reads(v, h["id"] as string))) },
  ];
}

/** The one role a sample person is made with. Manager follows from the rows, and nobody but the owner hands out Confidential. */
function roleOf(p: Doc): string {
  if ((p["roles"] as string[]).includes("hr")) return "hr";
  return (p["started"] as string) > TODAY ? "starter" : "employee";
}

/** The people of the sample: each becomes a staff member who can't sign in. */
export const SAMPLE_PEOPLE = WORLD.people.map((p) => ({ key: p["id"] as string, name: p["name"] as string, ...(p["email"] ? { email: p["email"] as string } : {}), role: roleOf(p) }));

export function sampleBundle(): { format: string; app: string; tables: SampleTable[] } {
  return { format: "adminium.sample/1", app: "hr", tables: [...setupTables(WORLD), ...leaveTables(WORLD), ...recordTables(WORLD)] };
}
