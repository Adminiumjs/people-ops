/**
 * One plain template per outbox kind, so a notice's mail goes from the first
 * install. T08 replaces these with the designed mails in eight languages.
 * A mail says that something changed and where to look: never a leave type.
 */
import { KINDS, templateKey, type Kind } from "./outbox.ts";

const WORDS: Record<Kind, { name: string; subject: string; body: string }> = {
  "leave-asked": { name: "Time off to decide", subject: "A time off request is waiting for you", body: "Someone has asked for time off and you can decide it. Open People to see it." },
  "leave-step": { name: "Time off, next step", subject: "A time off request has reached you", body: "A time off request has moved to the next step and you can decide it. Open People to see it." },
  "leave-change-asked": { name: "Change to decide", subject: "A change to time off is waiting for you", body: "Someone has asked to change approved time off. Open People to see it." },
  "leave-decided": { name: "Time off decided", subject: "Your time off request has an answer", body: "There is an answer to your time off request. Open People to see it." },
  "leave-cancelled": { name: "Time off cancelled", subject: "A time off request was cancelled", body: "A time off request you were told about has been cancelled. Open People to see it." },
  "leave-withdrawn": { name: "Time off withdrawn", subject: "Approved time off was withdrawn", body: "Approved time off has been withdrawn. Open People to see why." },
  "leave-sick-reported": { name: "Someone is away", subject: "Someone on your team is away today", body: "Someone on your team is away. Open People to see who." },
  "leave-sick-ended": { name: "Absence ended", subject: "An absence on your team has an end date", body: "An absence on your team now has its last day. Open People to see who and when." },
  "leave-recorded": { name: "Absence recorded", subject: "An absence was recorded", body: "An absence has been recorded. Open People to see it." },
  "leave-returned": { name: "Days returned", subject: "Your days have been given back", body: "Days have been given back to your balance. Open People to see them." },
  "leave-expiry": { name: "Days you have left", subject: "About the days you have left", body: "There is a notice about the days you have left. Open People to read it." },
  "records-expiring": { name: "Records running out", subject: "Some confidential records run out soon", body: "Some confidential records run out soon. Open People to see them." },
  "leave-adjusted": { name: "Your time off changed", subject: "Your time off has been updated", body: "HR has updated your time off after a change to your working days or terms. Open People to see it." },
};

const BRAND = { name: "", mark: "logo", accent: "#0e7490", fromName: "", fromEmail: "" };

export function emailTemplates(): unknown[] {
  return KINDS.map((kind) => ({
    key: templateKey(kind),
    brand: BRAND,
    name: { "en-US": WORDS[kind].name },
    vars: [],
    locales: { "en-US": { subject: WORDS[kind].subject, blocks: [{ block: "email.text", id: "body", data: { paras: [WORDS[kind].body] } }] } },
  }));
}
