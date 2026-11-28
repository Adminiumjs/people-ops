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
import { decideCard, readCard, setCover, withdrawCard } from "../desk/screens/manager/reads.ts";
import { mintKey } from "../desk/screens/request/model.ts";
import { endReport, sendReport } from "../desk/screens/sick/reads.ts";
import { askGiveUp, cancelRequest, readMyTimeOff } from "../desk/screens/timeoff/reads.ts";
import { DOCUMENTS_LINK, EMAIL_EN } from "../manifest/emails.ts";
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
      let carl: Seat;
      let cora: Seat;
      let annual: Row;
      let day = "2026-11-17";

      const inbox = async (): Promise<Mail[]> => (await (await fetch(`${stand.server.sink}/messages`)).json()) as Mail[];
      const seen = new Set<string>();
      /** The next mail to this person whose subject matches, not one already read. */
      const mailTo = (who: Seat, subject: string | RegExp) =>
        until(
          async () => {
            const all = await inbox();
            const index = all.findIndex((m, i) => !seen.has(String(i)) && m.to.some((t) => t.toLowerCase().includes(who.email)) && (typeof subject === "string" ? m.subject === subject : subject.test(m.subject)));
            if (index < 0) return undefined;
            seen.add(String(index));
            return all[index];
          },
          `a mail to ${who.email}: ${String(subject)}`,
          120_000,
        ).catch(async (error: unknown) => {
          // Say what did reach them: a mail in another language or with a blank is found at once.
          const theirs = (await inbox()).filter((m) => m.to.some((t) => t.toLowerCase().includes(who.email))).map((m) => m.subject);
          throw new Error(`${error instanceof Error ? error.message : String(error)}; they got: ${JSON.stringify(theirs)}`);
        });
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
      /** The row a rule's mail opens: its address on the desk (`documents/<id>`, `first-weeks/<id>`). */
      const rowLinked = (mail: Mail, section: string): string => {
        // The staff side's own mount, or the dashboard's frame round it (`/a/hr/…`) for a side shown inside the dashboard.
        const found = new RegExp(`https?://[^\\s"<>]*/(?:apps/hr/staff|a/hr)/${section}/([A-Za-z0-9_-]+)`).exec(mail.text)?.[1];
        if (found === undefined) throw new Error(`no ${section} link in: ${mail.text.slice(0, 600)}`);
        return found;
      };
      /** A write as the person, over their own session, through the data door every screen uses. */
      const write = async (who: Seat, method: "POST" | "PATCH", ref: string, values: Row, id?: unknown): Promise<Row> => {
        const path = id === undefined ? stand.data(ref) : `${stand.data(ref)}/${encodeURIComponent(String(id))}`;
        const reply = await who.person.caller.send<{ data: Row }>(method, path, { values });
        if (![200, 201].includes(reply.status)) throw new Error(`${method} ${ref} as ${who.email}: ${String(reply.status)} ${JSON.stringify(reply.body).slice(0, 600)}`);
        return reply.body.data;
      };
      const seat = async (person: Person, email: string, language: string): Promise<Seat> => {
        await stand.patch("employees", person.employeeId, { work_email: email, language });
        // A rule's mail goes to the address the person signs in with: an account made with a printed slip has none until it is given one.
        const account = await stand.staff.patch(`/api/v1/users/${person.userId}`, { email });
        if (account.status !== 200) throw new Error(`account e-mail: ${String(account.status)} ${JSON.stringify(account.body).slice(0, 300)}`);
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
        carl = await seat(co.carl, `carl@${domain}`, "en-US");
        cora = await seat(co.cora, `cora@${domain}`, "en-US");
        // Bob reads in German: a leave mail by his row's language, a rule's mail by the one his account says, set by him.
        const prefs = await bob.person.caller.patch("/api/v1/me/prefs", { locale: "de_DE" });
        if (prefs.status !== 200) throw new Error(`Bob's language: ${String(prefs.status)}`);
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

      it("a policy published asks each person its receipts list to read it, in their own language (M14)", async () => {
        const policy = (await stand.rows("handbook")).find((h) => h["slug"] === "time-off")!;
        const version = await write(hana, "POST", "handbook_versions", { handbook_id: policy["id"], version: 4, summary: "Who decides while a manager is away" });
        // Publishing writes who is asked to read it in the same save (AP-20): a receipt can't name somebody who can't open the draft.
        const receipts = [alice, bob].map((who) => ({ values: { employee_id: who.me.employee.id } }));
        // As HR, who also holds `employee`: a person holding two roles gets the wider row reach of the two (S35, Found 38).
        const published = await hana.person.caller.patch<{ data: Row }>(`${stand.data("handbook_versions")}/${encodeURIComponent(String(version["id"]))}`, { values: { state: "published" }, children: { read_receipts: receipts } });
        if (published.status !== 200) throw new Error(`publish: ${String(published.status)} ${JSON.stringify(published.body).slice(0, 600)}`);

        const mail = await mailTo(alice, "Please read: Time off policy, version 4");
        clean(mail);
        expect(mail.text).toContain("Who decides while a manager is away");
        expect(mail.text).toContain("choose “I've read this” at the end of the page");
        expect(rowLinked(mail, "documents")).toBe(String(version["id"]));
        // The link opens a row Alice reads: the published version.
        expect(await alice.desk.row("handbook_versions", version["id"] as string)).not.toBeNull();
        const german = await mailTo(bob, "Bitte lesen: Time off policy, Version 4");
        clean(german);
        // T09: German says Sie (5a4fd75).
        expect(german.text).toContain("Wenn Sie sie gelesen haben");
        // Mia has no receipt for it: nobody asked her, so nothing reaches her.
        expect((await inbox()).filter((m) => m.to.some((t) => t.toLowerCase().includes(mia.email)) && m.subject.includes("version 4"))).toEqual([]);
      }, 300_000);

      it("a first day welcomes the person, and a task shown is told to whoever does it, once (M15)", async () => {
        const list = await write(hana, "POST", "checklists", { employee_id: alice.me.employee.id, kind: "joining", anchor_date: "2026-11-20" });
        const shown = await write(hana, "POST", "checklist_tasks", { checklist_id: list["id"], group_name: "Day 1", title: "Laptop, desk and building access", position: 0, assignee_id: bob.me.employee.id, offset_days: 0, visible_offset_days: 0 });
        const later = await write(hana, "POST", "checklist_tasks", { checklist_id: list["id"], group_name: "Week 1", title: "Own the Tuesday dispatch run", position: 1, assignee_id: alice.me.employee.id, offset_days: 4, visible_offset_days: 3 });

        // A daily rule runs once for each morning, in the install's zone (the server's own: Berlin on a Mac, UTC on the
        // PC), so the clock is moved in steps that hold in either. First the 19th's run, which finds nothing yet: a whole
        // minute of the scheduler's ticks at midday.
        await stand.server.setClock(at("2026-11-19", "12:00"));
        await new Promise((done) => setTimeout(done, 80_000));
        // The 20th before anybody's 7:00: the task is shown at midnight by its timed move.
        await stand.server.setClock(at("2026-11-20", "00:30"));
        day = "2026-11-20";
        await until(async () => ((await stand.rows("checklist_tasks")).find((t) => t["id"] === shown["id"])?.["visibility"] === "visible" ? true : undefined), "the task shown on its day", 150_000);
        // Past 7:00 in every zone: the morning's run tells.
        await stand.server.setClock(at("2026-11-20", "07:30"));
        const welcome = await mailTo(alice, "Welcome, Alice Real. It's your first day.");
        clean(welcome);
        expect(welcome.text).toContain("Today is ");
        expect(welcome.text).not.toContain("2026-11-20");
        expect(rowLinked(welcome, "first-weeks")).toBe(String(list["id"]));

        const task = await mailTo(bob, "Eine Aufgabe für Sie: Laptop, desk and building access");
        clean(task);
        expect(task.text).toContain("Day 1");
        expect(rowLinked(task, "first-weeks")).toBe(String(shown["id"]));
        expect(await bob.desk.row("checklist_tasks", shown["id"] as string)).not.toBeNull();
        // A task not shown yet is told to nobody, and the one told is told once.
        const all = await inbox();
        expect(all.filter((m) => m.subject.endsWith("Own the Tuesday dispatch run"))).toEqual([]);
        expect(all.filter((m) => m.subject.endsWith("Laptop, desk and building access"))).toHaveLength(1);
        expect((await stand.rows("checklist_tasks")).find((t) => t["id"] === later["id"])?.["visibility"]).toBe("hidden");
      }, 420_000);

      it("a Confidential holder is told how many documents run out and the first date, nothing of which; nobody else is (M16)", async () => {
        // Hazel is HR and Confidential, and reads in German; Cora is Confidential alone. Hana (HR), Rex (Record keeper),
        // Mia and Alice hold no read of the table.
        const hazel = await seat(co.hazel, `hazel@${engine}.foundry-mail.dev`, "de-DE");
        const docs = stand.data("confidential_documents");
        for (const [title, expires] of [["Passport", "2027-01-15"], ["Visa", "2027-02-10"], ["Contract", "2027-06-30"]] as const) {
          const made = await co.hazel.caller.post(docs, { values: { employee_id: co.alice.employeeId, title, kind: "right-to-work", added_on: "2026-11-20", expires_on: expires } });
          if (made.status !== 201) throw new Error(`document: ${String(made.status)} ${JSON.stringify(made.body).slice(0, 300)}`);
        }
        // The engine's hourly round, whose 06:xx is the install's own (Berlin on a Mac, UTC on the PC): from just before
        // six UTC, the round it missed and the next both fall in it. Within 90 days of Sun 22 Nov: the passport and the
        // visa, not the contract, and not the sample's DOC-059 (22 Jan 2027), which is the sample's and left out.
        await stand.server.setClock(at("2026-11-22", "05:59"));
        const toHazel = await mailTo(hazel, /^Vertrauliche Dokumente laufen ab: 2, das erste am /);
        const toCora = await mailTo(cora, /^Confidential documents expiring: 2, the first on /);
        for (const [mail, many, one] of [[toHazel, "vertrauliche Dokumente laufen bald ab", "1 vertrauliches Dokument"], [toCora, "2 confidential documents expire soon, the first on", "1 confidential document expires"]] as const) {
          clean(mail);
          // The first date, in the reader's language and with its year; the heading for more than one, not for one.
          expect(mail.subject).toMatch(/15.*2027|2027.*15/);
          expect(mail.text).toContain(many);
          expect(mail.text).not.toContain(one);
          // No name, title or kind of a document, and nobody it is about.
          expect(`${mail.subject} ${mail.text}`).not.toMatch(/Passport|Visa|Contract|right-to-work|right to work|Alice|DOC-/i);
          expect(mail.text).toMatch(new RegExp(`/apps/hr/staff/${DOCUMENTS_LINK.slice("{{staff_url}}".length)}`));
        }
        expect(toHazel.text).toContain("Diese E-Mail nennt absichtlich keine Namen und keine Arten.");
        expect(toCora.text).toContain("This e-mail leaves out names and kinds on purpose.");
        // Told to the two holders, once each, and to nobody else.
        const told = (await inbox()).filter((m) => /^(Vertrauliche Dokumente laufen ab|Confidential documents expiring)/.test(m.subject));
        expect(told.flatMap((m) => m.to.map((t) => t.toLowerCase())).sort()).toEqual([cora.email, hazel.email].sort().map((e) => expect.stringContaining(e)));
        expect(told).toHaveLength(2);
      }, 420_000);

      it("the morning tells the next person up, the person still away, a cover and a leaver, each once (M03, M11, M12, M17)", async () => {
        // Monday 23 November, London. Alice asks and Mia never answers; Bob reports himself off for the day; Mia names
        // Hana to decide for her on Wednesday and Thursday; HR records that Cora leaves on Thursday, and tells her.
        await stand.server.setClock(at("2026-11-23", "09:00"));
        day = "2026-11-23";
        const waiting = await ask(alice, "2027-03-15", "2027-03-16");
        await mailTo(mia, "Alice Real asked for time off");
        const sent = await sendReport(bob.desk, bob.me, day, mintKey());
        if (!sent.ok) throw new Error(`refused: ${sent.refusal.wireCode} ${sent.refusal.message}`);
        const report = String(sent.value.card.id);
        const named = await setCover(mia.desk, hana.me.employee.id, "2026-11-25", "2026-11-26");
        if (!named.ok) throw new Error(`cover refused: ${named.refusal.wireCode} ${named.refusal.message}`);
        const runs = `/api/v1/leave/${stand.connectionId}/runs`;
        const preview = await hana.person.caller.post<{ data: { run: { id: string } } }>(runs, { kind: "leaver", scope: { employee_id: String(cora.me.employee.id) }, input: { last_day: "2026-11-26", announced: true } });
        if (preview.status !== 201) throw new Error(`leaver preview: ${String(preview.status)} ${JSON.stringify(preview.body).slice(0, 600)}`);
        const applied = await hana.person.caller.post(`${runs}/${preview.body.data.run.id}/apply`, {});
        if (applied.status !== 200) throw new Error(`leaver apply: ${String(applied.status)} ${JSON.stringify(applied.body).slice(0, 600)}`);

        // Tuesday, 06:10 in London: the report's last day has gone by, and Bob works today (M11, in his language).
        await stand.server.setClock(at("2026-11-24", "06:10"));
        day = "2026-11-24";
        const still = await mailTo(bob, EMAIL_DE.kinds["leave-still-off"].subject);
        clean(still);
        // (A session signed in on the 17th has run out by now, so the links are read, not opened.)
        expect(linked(still)).toBe(report);

        // Wednesday: two of Mia's working days have passed (M03), and Hana's cover starts (M12).
        await stand.server.setClock(at("2026-11-25", "06:10"));
        day = "2026-11-25";
        // Alice's give-up from the 17th still waits at Mia too, so Carl is told of it as well: find this request's.
        let waited = await mailTo(carl, "Alice Real's time off has waited for an answer");
        for (let more = 0; linked(waited) !== waiting && more < 3; more += 1) {
          clean(waited);
          waited = await mailTo(carl, "Alice Real's time off has waited for an answer");
        }
        clean(waited);
        expect(waited.text).toContain(EMAIL_EN.noDetail);
        expect(linked(waited)).toBe(waiting);
        const covering = await mailTo(hana, "From today, you decide time off for someone");
        clean(covering);
        // It names nobody and counts nothing; its button opens the approvals.
        expect(covering.text).not.toContain("Mia");
        expect(covering.text).toMatch(/\/apps\/hr\/staff\/approvals/);

        // Thursday: Cora's last day (M17), no figure in it.
        await stand.server.setClock(at("2026-11-26", "06:10"));
        day = "2026-11-26";
        const owed = await mailTo(cora, "Days owed when you leave");
        clean(owed);
        expect(owed.text).not.toMatch(/\d+(\.\d+)? days/);
        expect(owed.text).toMatch(/\/apps\/hr\/staff\/time-off/);

        // A second morning the same day tells nobody again.
        await stand.server.setClock(at("2026-11-26", "06:50"));
        await new Promise((done) => setTimeout(done, 70_000));
        const all = await inbox();
        for (const subject of [EMAIL_DE.kinds["leave-still-off"].subject, "From today, you decide time off for someone", "Days owed when you leave"]) {
          expect(all.filter((m) => m.subject === subject), subject).toHaveLength(1);
        }
        const toCarl = all.filter((m) => m.subject === "Alice Real's time off has waited for an answer").map(linked);
        expect(toCarl.filter((id) => id === waiting)).toHaveLength(1);
        expect(new Set(toCarl).size).toBe(toCarl.length);
      }, 900_000);

      it("Friday morning tells a manager who in their team is away next week and what waits, once (M18, S53)", async () => {
        // Thursday 26 November: Alice asks for Monday and Tuesday of next week, and Mia approves. Her request of
        // 15 March (and her give-up of 15 February) still wait at Mia.
        await stand.server.setClock(at("2026-11-26", "09:00"));
        day = "2026-11-26";
        const id = await ask(alice, "2026-11-30", "2026-12-01");
        await mailTo(mia, "Alice Real asked for time off");
        expect((await decideCard(mia.desk, await cardOf(mia, id), "approved", null, day)).ok).toBe(true);
        await mailTo(alice, "Your time off request has an answer");

        // Friday 27 November, 06:10 in London (Mia's place): the weekly round tells each manager.
        await stand.server.setClock(at("2026-11-27", "06:10"));
        day = "2026-11-27";
        const note = await mailTo(mia, EMAIL_EN.kinds["leave-weekly"].subject);
        clean(note);
        // The engine's body, in Mia's language: what waits, then who is away, every line without a type.
        expect(note.text).toMatch(/Decisions waiting · \d+/);
        expect(note.text).toContain("Time off · ");
        expect(note.text).toMatch(/Away next week · /);
        expect(note.text).toContain("Alice");
        expect(note.text).not.toContain("Queue clear.");
        expect(note.text).not.toContain("Full house.");
        expect(note.text).toMatch(/Open the queue: https?:\/\/[^\s]*\/apps\/hr\/staff\/approvals/);
        expect(note.text).toContain("It says who is away, never why.");
        // Nobody who leads no one is told: Alice and Bob manage nobody.
        const all = await inbox();
        const weekly = (m: Mail) => m.subject === EMAIL_EN.kinds["leave-weekly"].subject || m.subject === EMAIL_DE.kinds["leave-weekly"].subject;
        for (const who of [alice, bob]) expect(all.filter((m) => weekly(m) && m.to.some((t) => t.toLowerCase().includes(who.email))), who.email).toEqual([]);

        // Later the same hour, the round tells nobody again.
        await stand.server.setClock(at("2026-11-27", "06:50"));
        await new Promise((done) => setTimeout(done, 70_000));
        expect((await inbox()).filter((m) => weekly(m) && m.to.some((t) => t.toLowerCase().includes(mia.email)))).toHaveLength(1);
      }, 600_000);
    });
  });
});
