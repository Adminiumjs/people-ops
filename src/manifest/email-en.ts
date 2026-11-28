/**
 * The e-mails' English words and their shape. A module of its own, with nothing
 * of the manifest in it, so a screen can show a template's own words without
 * carrying the manifest into the page.
 *
 * Short marks stand for the outbox's variables and are expanded in `emails.ts`,
 * so a translator never retypes one:
 *
 *   {N} the reader's first name · {P} the person the request is about
 *   {FROM} {TO} the request's first and last day · {NFROM} {NTO} the days asked for instead
 *   {STATE} the request's state, in the reader's language · {APP} the company's name
 *
 * The rules every mail keeps (P3, BN-14): a mail never names a leave type or
 * says "sick", to anyone, because mail reaches lock screens and shared inboxes;
 * a link only opens the request and decides nothing; no figure of a balance.
 */
import type { Kind } from "./outbox.ts";

export interface KindWords {
  /** The template's name in the console. */
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  intro: string;
}

export interface Words {
  kinds: Record<Kind, KindWords>;
  /** Lines of a request's facts. */
  who: string;
  firstDay: string;
  lastDay: string;
  now: string;
  askedFor: string;
  /** The button on every mail about one request. */
  open: string;
  /** The button on a mail about the person's days, not one request. */
  openMine: string;
  /** The button on the cover's mail: the requests they now decide. */
  openQueue: string;
  /** Under the button: the link opens, it never decides. */
  linkOnly: string;
  /** Why the reader got it: they decide it, or it is theirs. */
  whyDecide: string;
  whyYours: string;
  /** A change of approved days, or a give-up, said in the change mail. */
  changeLine: string;
  cancelLine: string;
  /** The approved days stand until somebody decides. */
  stays: string;
  nothingToDo: string;
  readWhy: string;
  noDetail: string;
  footer: string;
  /** M16: confidential documents running out, told as a count and the first date only (S39). */
  expiring: {
    /** The heading and intro for more than one; the kind's own `heading` and `intro` are for one. */
    headingMany: string;
    introMany: string;
    /** Says the mail names no document and no kind, on purpose. */
    leavesOut: string;
    why: string;
    open: string;
  };
  /** M18: the weekly team note (S53). The engine writes its body; these are the template's own blocks and button. */
  weekly: {
    why: string;
    open: string;
  };
}

export const EMAIL_EN: Words = {
  kinds: {
    "leave-asked": {
      name: "Time off to decide",
      subject: "{P} asked for time off",
      preheader: "{FROM} to {TO}. Open the request to decide.",
      heading: "{P} asked for time off",
      intro: "Hello {N}, {P} asked for time off, and you can decide it.",
    },
    "leave-step": {
      name: "Time off, second step",
      subject: "Second step: {P}'s time off",
      preheader: "The first step is approved. The next one is yours.",
      heading: "Second step: {P}'s time off",
      intro: "Hello {N}, the first step of {P}'s time off is approved, and the second step is yours to decide.",
    },
    "leave-change-asked": {
      name: "Change of approved time off to decide",
      subject: "{P} asked about approved time off",
      preheader: "Until you decide, the days already approved stay booked.",
      heading: "{P} asked about approved time off",
      intro: "Hello {N}, {P} asked about time off that is already approved.",
    },
    "leave-decided": {
      name: "Your time off has an answer",
      subject: "Your time off request has an answer",
      preheader: "{FROM} to {TO}. Open the request to see it.",
      heading: "Your time off request has an answer",
      intro: "Hello {N}, your request for time off has been decided.",
    },
    "leave-cancelled": {
      name: "Time off cancelled before a decision",
      subject: "{P} cancelled a time off request",
      preheader: "There's nothing for you to do.",
      heading: "{P} cancelled a time off request",
      intro: "Hello {N}, {P} cancelled the time off you were asked to decide.",
    },
    "leave-withdrawn": {
      name: "Approved time off withdrawn",
      subject: "Your approved time off was withdrawn",
      preheader: "{FROM} to {TO}. The days are back in your balance.",
      heading: "Your approved time off was withdrawn",
      intro: "Hello {N}, time off that was approved for you has been withdrawn. The days are back in your balance.",
    },
    "leave-sick-reported": {
      name: "Someone won't be in",
      subject: "{P} won't be in",
      preheader: "From {FROM}. Plan the day without them.",
      heading: "{P} won't be in",
      intro: "Hello {N}, {P} told {APP} they won't be in from {FROM}.",
    },
    "leave-sick-ended": {
      name: "Someone is back",
      subject: "{P} is back",
      preheader: "The last day away was {TO}.",
      heading: "{P} is back",
      intro: "Hello {N}, {P} is back. The last day away was {TO}.",
    },
    "leave-recorded": {
      name: "Time away recorded",
      subject: "Time away was recorded for you",
      preheader: "{FROM} to {TO}.",
      heading: "Time away was recorded for you",
      intro: "Hello {N}, time away was recorded for you, from {FROM} to {TO}.",
    },
    "leave-returned": {
      name: "Days given back",
      subject: "Days of your time off are back in your balance",
      preheader: "Open your time off to see which.",
      heading: "Days are back in your balance",
      intro: "Hello {N}, some days of your time off were given back to you.",
    },
    "leave-expiry": {
      name: "Days you have left",
      subject: "About the days of time off you have left",
      preheader: "Please keep this e-mail: it is your record of this notice.",
      heading: "About the days of time off you have left",
      intro: "Hello {N}, there is a notice about the days you have left. Open your time off to read it.",
    },
    "leave-adjusted": {
      name: "Your time off was worked out again",
      subject: "Your time off has been updated",
      preheader: "Your working days or terms changed.",
      heading: "Your time off has been updated",
      intro: "Hello {N}, your working days or terms changed, so your time off was worked out again.",
    },
    "leave-waited": {
      name: "Time off that has waited",
      subject: "{P}'s time off has waited for an answer",
      preheader: "You can decide it now too.",
      heading: "{P}'s time off has waited for an answer",
      intro: "Hello {N}, {P}'s request for time off has waited, so you can decide it now too. Whoever decides first, decides.",
    },
    "leave-still-off": {
      name: "Still away?",
      subject: "Are you still away?",
      preheader: "Your report's last day was {TO}.",
      heading: "Are you still away?",
      intro: "Hello {N}, the last day you said you'd be away was {TO}. If you're back, say so; if you're still away, say until when.",
    },
    "leave-covering": {
      name: "You're deciding for someone",
      subject: "From today, you decide time off for someone",
      preheader: "Their requests come to your approvals.",
      heading: "From today, you decide time off for someone",
      intro: "Hello {N}, from today you decide time off for a manager who is away. Their people's requests come to your approvals until the cover ends.",
    },
    "leave-days-owed": {
      name: "Days owed when you leave",
      subject: "Days owed when you leave",
      preheader: "Open your time off to see them.",
      heading: "Days owed when you leave",
      intro: "Hello {N}, today is your last day, and the days of time off owed when you leave have been worked out. Open your time off to see them.",
    },
    "records-expiring": {
      name: "Confidential documents expiring",
      subject: "Confidential documents expiring: {C}, the first on {D}",
      preheader: "Sign in to see which.",
      heading: "1 confidential document expires on {D}",
      intro: "Hello {N}, to see which one, sign in and open Documents.",
    },
    "leave-weekly": {
      name: "Weekly team note",
      subject: "Your weekly team note",
      preheader: "Who in your team is away next week, and what waits for you.",
      heading: "Your week ahead",
      intro: "Hello {N}, here is who in your team is away next week, and what waits for your decision.",
    },
  },
  who: "Who",
  firstDay: "First day",
  lastDay: "Last day",
  now: "Now",
  askedFor: "Asked for instead",
  open: "Open the request",
  openMine: "Open my time off",
  openQueue: "Open my approvals",
  linkOnly: "The link only opens the request. Nothing is decided until you choose in {APP}.",
  whyDecide: "Why you got this: you decide this request, or you are covering for someone who does.",
  whyYours: "Why you got this: it is about your own time off.",
  changeLine: "{P} asked to change the days to {NFROM} to {NTO}.",
  cancelLine: "{P} asked to give this time off up.",
  stays: "Until you decide, the days already approved stay booked.",
  nothingToDo: "There's nothing for you to do.",
  readWhy: "Open the request to see who decided and what they wrote.",
  noDetail: "This e-mail leaves out the kind of time off on purpose.",
  footer: "{APP} · People Ops",
  expiring: { headingMany: "{C} confidential documents expire soon, the first on {D}", introMany: "Hello {N}, to see which ones, sign in and open Documents.", leavesOut: "This e-mail leaves out names and kinds on purpose.", why: "Why you got this: you may read confidential documents in {APP}.", open: "Open Documents" },
  weekly: { why: "You get this note once a week because people in your team report to you. It says who is away, never why.", open: "Open the queue" },
};
