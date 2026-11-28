/**
 * THE E-MAILS (T08), AS THE SERVER SENDS THEM, TO THE PEOPLE WHO GET THEM.
 *
 * On each engine the shipped app is installed with its sample, and real people
 * get their accounts through the app's door (`company.ts`): Mia manages Alice
 * and Bob, Hana is HR. Each acts through the desk's own reads and moves over
 * their own session, and every mail is read from the SMTP sink, so a variable
 * nothing fills, a link that opens the wrong thing or a word a mail must never
 * say fails here and not in somebody's inbox.
 *
 * Each mail's link is then opened as the desk opens it (`time-off/<id>`, S31),
 * by the person who got it: the person's own request, or the decision.
 *
 * These are SOURCE engines: the app's tables on SQLite, Postgres or MySQL, the
 * meta store (and the outbox's sender) the harness's SQLite.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import type { AdminiumDesk } from "../desk/adminiumDesk.ts";
import type { Me } from "../desk/door.ts";
import { itemIdOf } from "../desk/nav.ts";
import { seenOf } from "../desk/screens/home/model.ts";
import { readOneRequest } from "../desk/screens/item/reads.ts";
import { decideCard, readCard, withdrawCard } from "../desk/screens/manager/reads.ts";
import { mintKey } from "../desk/screens/request/model.ts";
import { endReport, sendReport } from "../desk/screens/sick/reads.ts";
import { askGiveUp, cancelRequest, readMyTimeOff } from "../desk/screens/timeoff/reads.ts";
import { EMAIL_EN } from "../manifest/emails.ts";
import { EMAIL_DE } from "../manifest/email-words.ts";
import { makeCompany, type Company, type Person } from "./company.ts";
import { deskOf, meOf } from "./desk.ts";
import { ENGINES, missing, PORTS_PER_ENGINE, until, type Engine } from "./harness.ts";
import { PORT_BASE, standUp, type Row, type Stand } from "./stand.ts";

const why = missing();
if (why !== null && process.env["ADMINIUM_REQUIRE_CONTRACT"] === "1") throw new Error(`the mail contract must run here, and cannot: ${why}`);

const DB = "lane_e_mails";
const at = (day: string, time = "09:40") => Date.parse(`${day}T${time}:00Z`);

interface Mail {
  to: string[];
  subject: string;
  text: string;
  html: string;
}
interface Seat {
  person: Person;
  desk: AdminiumDesk;
  me: Me;
  email: string;
}

/** Words no mail may say, in the languages these people read (BN-14). */
const SICK = /\bsick|\bill\b|illness|krank|annual leave|urlaub\b/i;

describe.skipIf(why !== null)(`the e-mails as their people get them${why === null ? "" : ` — skipped: ${why}`}`, () => {
  ENGINES.forEach(([engine, available], index) => {
    describe.skipIf(!available)(`on ${engine}`, () => {
      let stand: Stand;
      let co: Company;
      let mia: Seat;
      let alice: Seat;
      let bob: Seat;
      let hana: Seat;
      let annual: Row;
      let day = "2026-11-17";

      const inbox = async (): Promise<Mail[]> => (await (await fetch(`${stand.server.sink}/messages`)).json()) as Mail[];
      const seen = new Set<string>();
      /** The next mail to this person whose subject matches, not one already read. */
      const mailTo = (who: Seat, subject: string) =>
        until(
          async () => {
            const all = await inbox();
            const index = all.findIndex((m, i) => !seen.has(String(i)) && m.to.some((t) => t.toLowerCase().includes(who.email)) && m.subject === subject);
            if (index < 0) return undefined;
            seen.add(String(index));
            return all[index];
          },
          `a mail to ${who.email}: ${subject}`,
          120_000,
        );
      /** What every mail keeps: nothing unfilled, no sickness word, no type. */
      const clean = (mail: Mail) => {
        for (const part of [mail.subject, mail.text, mail.html]) {
          expect(part, part.slice(0, 400)).not.toContain("{{");
          expect(part, part.slice(0, 400)).not.toMatch(SICK);
        }
      };
      /** The request a mail's button opens: its own desk address. */
      const linked = (mail: Mail): string => {
        const found = /https?:\/\/[^\s"<>]*\/apps\/hr\/staff\/(time-off\/[A-Za-z0-9_-]+)/.exec(mail.text)?.[1];
        const id = found === undefined ? null : itemIdOf(found);
        if (id === null) throw new Error(`no request link in: ${mail.text.slice(0, 600)}`);
        return id;
      };
      const seat = async (person: Person, email: string, language: string): Promise<Seat> => {
        await stand.patch("employees", person.employeeId, { work_email: email, language });
        const { desk } = await deskOf(person.caller);
        return { person, desk, me: await meOf(desk), email };
      };
      const ask = async (who: Seat, first: string, last: string): Promise<string> => {
        const made = await who.desk.leave.request({ employee_id: who.me.employee.id, leave_type_id: annual["id"] as string, first_day: first, last_day: last, first_part: "full", last_part: "full" }, mintKey());
        if (!made.ok) throw new Error(`refused: ${made.refusal.wireCode} ${made.refusal.message}`);
        return String(made.value.id);
      };
      const cardOf = async (who: Seat, id: string) => {
        const read = await readCard(who.desk, id);
        if (read.card === null) throw new Error(`no card of ${id}`);
        return read.card;
      };
      const own = async (who: Seat, id: string) => (await readMyTimeOff(who.desk, who.me)).requests.find((r) => String(r.id) === id)!;
      const opensAs = async (who: Seat, id: string) => {
        const read = await readOneRequest(who.desk, who.me, id);
        return read.kind === "decide" ? read.card.as : read.kind;
      };

      beforeAll(async () => {
        stand = await standUp(engine as Engine, PORT_BASE + 170 + index * PORTS_PER_ENGINE, DB);
        // The server's public address: what a mail's link starts with (`system.publicOrigin`).
        const set = await stand.staff.put("/api/v1/settings/email", { publicOrigin: stand.server.base });
        if (![200, 204].includes(set.status)) throw new Error(`public origin: ${JSON.stringify(set.body).slice(0, 300)}`);
        co = await makeCompany(stand, engine);
        const domain = `${engine}.foundry-mail.dev`;
        mia = await seat(co.mia, `mia@${domain}`, "en-US");
        alice = await seat(co.alice, `alice@${domain}`, "en-US");
        bob = await seat(co.bob, `bob@${domain}`, "de-DE");
        hana = await seat(co.hana, `hana@${domain}`, "en-US");
        annual = (await stand.rows("leave_types")).find((t) => t["code"] === "annual")!;
        await stand.server.setClock(at(day, "10:30"));
      }, 900_000);
      afterAll(async () => {
        await stand?.server.stop();
      });

      it("a request reaches its manager, whose link opens the decision; the person's opens their own", async () => {
        const id = await ask(alice, "2026-12-07", "2026-12-08");
        const mail = await mailTo(mia, "Alice Real asked for time off");
        clean(mail);
        expect(mail.text).toContain("Hello Mia, Alice Real asked for time off, and you can decide it.");
        expect(mail.text).toContain("The link only opens the request.");
        expect(mail.text).toContain(EMAIL_EN.whyDecide);
        expect(linked(mail)).toBe(id);
        expect(await opensAs(mia, id)).toBe("manager");
        expect(await opensAs(bob, id)).toBe("none");

        const done = await decideCard(mia.desk, await cardOf(mia, id), "approved", null, day);
        expect(done.ok).toBe(true);
        const answer = await mailTo(alice, "Your time off request has an answer");
        clean(answer);
        expect(answer.text).toContain(EMAIL_EN.whyYours);
        expect(linked(answer)).toBe(id);
        expect(await opensAs(alice, id)).toBe("own");
      }, 240_000);

      it("an answer reaches the person in their own language", async () => {
        const id = await ask(bob, "2026-12-14", "2026-12-15");
        await mailTo(mia, "Bob Real asked for time off");
        const done = await decideCard(mia.desk, await cardOf(mia, id), "declined", "That week is the audit.", day);
        expect(done.ok).toBe(true);
        const answer = await mailTo(bob, EMAIL_DE.kinds["leave-decided"].subject);
        clean(answer);
        expect(answer.text).toContain("Hallo Bob,");
        expect(answer.text).toContain(EMAIL_DE.whyYours);
        // The decider's words stay in the desk: the mail only says there is an answer.
        expect(answer.text).not.toContain("That week is the audit.");
        expect(linked(answer)).toBe(id);
      }, 240_000);

      it("a report tells the manager who and from when, never why or what kind", async () => {
        const sent = await sendReport(bob.desk, bob.me, day, mintKey());
        if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode} ${sent.refusal.message}`);
        const id = String(sent.value.card.id);
        const mail = await mailTo(mia, "Bob Real won't be in");
        clean(mail);
        expect(mail.text).toContain(EMAIL_EN.noDetail);
        expect(linked(mail)).toBe(id);
        expect(await opensAs(mia, id)).toBe("manager");

        await stand.server.setClock(at("2026-11-18", "08:00"));
        day = "2026-11-18";
        const report = await own(bob, id);
        const back = await endReport(bob.desk, report, "2026-11-17");
        if (!back.ok) throw new Error(`refused: ${back.refusal.wireCode} ${back.refusal.message}`);
        const ended = await mailTo(mia, "Bob Real is back");
        clean(ended);
        expect(linked(ended)).toBe(id);
      }, 240_000);

      it("a pending request cancelled tells the manager there's nothing to do", async () => {
        const id = await ask(alice, "2027-01-11", "2027-01-12");
        await mailTo(mia, "Alice Real asked for time off");
        const done = await cancelRequest(alice.desk, await own(alice, id));
        expect(done.ok).toBe(true);
        const mail = await mailTo(mia, "Alice Real cancelled a time off request");
        clean(mail);
        expect(mail.text).toContain(EMAIL_EN.nothingToDo);
        expect(linked(mail)).toBe(id);
      }, 240_000);

      it("giving up approved leave asks the manager, and says it is a give-up (S23)", async () => {
        const id = await ask(alice, "2027-02-15", "2027-02-16");
        await mailTo(mia, "Alice Real asked for time off");
        expect((await decideCard(mia.desk, await cardOf(mia, id), "approved", null, day)).ok).toBe(true);
        await mailTo(alice, "Your time off request has an answer");
        const asked = await askGiveUp(alice.desk, await own(alice, id), "Plans fell through.");
        if (!asked.ok) throw new Error(`refused: ${asked.refusal.wireCode} ${asked.refusal.message}`);
        const mail = await mailTo(mia, "Alice Real asked about approved time off");
        clean(mail);
        expect(mail.text).toContain("Alice Real asked to give this time off up.");
        expect(mail.text).toContain(EMAIL_EN.stays);
        // The person's reason stays in the desk.
        expect(mail.text).not.toContain("Plans fell through.");
        expect(linked(mail)).toBe(id);
        expect(await opensAs(mia, id)).toBe("manager");
      }, 240_000);

      it("a second step reaches HR, and HR's withdrawal reaches the person", async () => {
        const id = await ask(bob, "2027-03-01", "2027-03-09");
        await mailTo(mia, "Bob Real asked for time off");
        const first = await decideCard(mia.desk, await cardOf(mia, id), "approved", null, day);
        expect(first.ok && first.value.step).toBe(2);
        const step = await mailTo(hana, "Second step: Bob Real's time off");
        clean(step);
        expect(linked(step)).toBe(id);
        expect(await opensAs(hana, id)).toBe("hr");
        const booked = await decideCard(hana.desk, await cardOf(hana, id), "approved", null, day);
        expect(booked.ok && booked.value.status).toBe("approved");
        await mailTo(bob, EMAIL_DE.kinds["leave-decided"].subject);

        const card = await cardOf(hana, id);
        const gone = await withdrawCard(hana.desk, card, "The audit moved to that week.");
        if (!gone.ok) throw new Error(`refused: ${gone.refusal.wireCode} ${gone.refusal.message}`);
        const mail = await mailTo(bob, EMAIL_DE.kinds["leave-withdrawn"].subject);
        clean(mail);
        expect(mail.text).not.toContain("The audit moved");
        expect(linked(mail)).toBe(id);
        expect(await opensAs(bob, id)).toBe("own");
        expect(seenOf(await own(bob, id)).status).toBe("withdrawn");
      }, 300_000);
    });
  });
});
