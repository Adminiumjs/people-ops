/**
 * HR's door: the writes only HR makes, and the app's people door. Reached as
 * `door.hr`, beside `door.leave`, and never past it.
 *
 * THE CLIENT DECIDES NOTHING here either. Which role a new person gets, whether
 * a sign-in link may be issued, what a run would change and what it changed are
 * the server's answers, carried as they came. A refusal is a value with its
 * code and, for the people door, its `reason`; only a lost session, a rate
 * limit or a server that did not answer throws.
 *
 * ON THE ENGINE (`6b00a1fc5`): `/data` creates and saves (a tree create takes
 * its one-to-one rows in `children`, by the app's table refs), the people door
 * (`/apps/hr/people/access`, `invite`, `:row/suspend`, `:row/sign-in-link`,
 * `claim-me`), the leave runs (`/leave/:connectionId/runs*`: `close`, `recount`,
 * `terms`, each with its undo), and a held lot's fresh notice (`expiry/:lot/fresh`).
 */
import type { Table } from "../door.ts";
import { isApiError, type Id, type Row } from "../wire.ts";

// ── the people door ─────────────────────────────────────────────────────────

/** Where a person's account stands, as the door reads it. `none`: no account yet. `sample`: a sample person, whom the door never invites, links or stops (S27 a). */
/** `ended`: a leaving ended their access and the row names no account now; Bring back is the way in again (S38 c). */
export type AccessState = "none" | "invited" | "active" | "suspended" | "sample" | "ended";

export interface PersonAccess {
  /** The `employees` row's key. */
  row: string;
  state: AccessState;
  /** The sign-in name, for someone with no company mailbox; null when they sign in by address. For `ended`, the one their last account had. */
  signInName: string | null;
  /** Whether a link or slip handed out is still waiting to be used. */
  linkLive: boolean;
  linkExpiresAt: number | null;
  /** Whether HR may hand out a new sign-in link. When not, `why` is the server's sentence. */
  mayIssue: boolean;
  why?: string;
}

export interface InviteLine {
  row: string;
  /** For someone with no company mailbox. Absent: the row's work e-mail. */
  signInName?: string;
  deliver?: "mail" | "slip";
  /** The row a person who is coming back last held. */
  rehireOf?: string;
}

/** A printed slip's code. `short` is what a person types under "Have a code?". */
export interface Slip {
  token: string;
  short: string | null;
  expiresAt: number;
}

export interface InviteResult {
  row: string;
  outcome: "invited" | "confirm-sent" | "refused";
  /** Why a line was refused: `HAS_ACCOUNT`, `NO_ADDRESS`, `SIGN_IN_NAME_TAKEN`, `ADDRESS_ON_ANOTHER_ACCOUNT`, … */
  reason?: string;
  /** A free sign-in name, when the asked one was taken. */
  suggestion?: string;
  userId?: string;
  emailSent?: boolean;
  slip?: Slip;
}

export interface IssuedLink {
  emailSent: boolean;
  slip?: Slip;
}

// ── leave runs ──────────────────────────────────────────────────────────────

export interface RunView {
  id: string;
  kind: string;
  year: number | null;
  /** `preview`, then `applied` or `partly` as lines are posted. The server's word. */
  state: string;
  made_by: string | null;
  at: string | null;
  /** How many lines fall in each outcome, as the server counts them. */
  counts: Record<string, number>;
}

export interface RunLine {
  id: string;
  employee_id: string;
  name: string;
  leave_type_id: string | null;
  /** The line's group: for a close, `carries`, `lapses`, `no-notice`, `away`, … */
  outcome: string;
  figures: Record<string, unknown>;
  applied_at: string | null;
  undone_at: string | null;
  error: string | null;
}

export interface RunPage {
  run: RunView;
  lines: RunLine[];
  nextCursor: string | null;
  /** How many sample people the preview left out (S27 d). Absent on an engine that does not say. */
  sampleSkipped?: number;
}

export interface RunAsk {
  kind: string;
  year?: number;
  scope?: { employee_id?: string };
  input?: Record<string, unknown>;
}

export interface RunApplied {
  run: RunView;
  applied: string[];
  changed: string[];
  failed: { id: string; code: string; message: string }[];
  skipped: string[];
}

export interface RunUndone {
  run: RunView;
  undone: string[];
  refused: { id: string; code: string; message: string; details?: unknown }[];
}

/** A fresh notice, as written: the days at risk and the last day to take them. */
export interface FreshNotice {
  id: string;
  employee_id: string;
  leave_type_id: string;
  year: number;
  at_risk: number;
  sent_at: string | null;
  take_by: string;
}

/** Where a report stands: `processing`, `ready`, `failed`, `cancelled`, `expired` (the server's words). */
export interface ReportState {
  status: string;
  rowCount: number | null;
  expiresAt: number | null;
}

/** A file as uploaded: its headers and first rows. */
export interface Uploaded {
  fileId: string;
  filename: string;
  columns: string[];
  sampleRows: string[][];
  totalRows: number;
}

export interface ImportCounts {
  new: number;
  here: number;
  refused: number;
  waiting: number;
}

/** One line of the file, as the people door judged it. `waiting`: its manager is on a later line. */
export interface ImportLine {
  line: number;
  outcome: "new" | "here" | "refused" | "waiting";
  reason?: string;
  column?: string;
  detail?: string;
  lines?: number[];
  waitingOn?: number;
  key?: string;
  row?: string;
  manager?: { line: number } | { row: string };
  changesManager?: true;
}

export interface ImportPreview {
  total: number;
  counts: ImportCounts;
  lines: ImportLine[];
  /** The rows a run would make in each looked-up table, by name (new departments and positions). */
  willCreate: Record<string, { name: string; within?: string }[]>;
  needsUpdate: number[];
}

/** A period a record is kept for. */
export interface KeepFor {
  n: number;
  unit: "hours" | "days" | "months" | "years";
}

/** `GET /apps/:key/records-statement`: every `words` and `always[].text` is in the asked language. */
export interface RecordsStatement {
  app: string;
  installId: string;
  connectionId: string;
  name: string;
  locale: string;
  at: number;
  classes: { key: string; label: string; what: string | null; tables: string[]; keep: KeepFor; changed: boolean; then: "delete" | "empty" | "bundle"; law: string | null; words: { keep: string; then: string; law: string | null } }[];
  tables: { ref: string; label: string; class: string | null; named: boolean; logged: boolean; private: boolean; readers: { role: string; name: string; rows: "all" | "own" | "team" | "some"; columns: "all" | "some" }[]; words: { readers: string; keep: string; notes: string[] } }[];
  server: { key: string; keep: KeepFor; untilRead: boolean; floor: boolean; readers: { role: string; name: string }[]; alsoYou: boolean; words: { what: string; keep: string; readers: string } }[];
  always: { key: string; text: string }[];
}

/**
 * `GET /leave/:connectionId/absence-by-team` (D35, S53), HR's alone and only
 * while the app's switch is on: annual leave TAKEN in the period by each team
 * (today's department), in days. A team under five is withheld with its people
 * and no figure, and when exactly one team is small the next smallest is
 * withheld too, so no small group can be worked out from the rest. `key` ''
 * is the people in no team; `label` is worded in HR's language.
 */
export interface TeamReport {
  asOf: string;
  from: string;
  to: string;
  teams: { key: string; label: string; people: number; days: number }[];
  withheld: { key: string; label: string; people: number }[];
}

/** One of Get started's gaps: how many, and the first 50 by name. */
export interface SetupGap {
  count: number;
  people: { id: string; name: string }[];
}

/** `GET /leave/:connectionId/setup` (A10), HR's alone: what Get started checks before anyone signs in. */
export interface SetupFacts {
  /** The venue's day the answer was worked out on. */
  asOf: string;
  /** People on the books that day, the sample's among them, and how many of them are the sample's. */
  people: number;
  sample: number;
  gaps: { noManager: SetupGap; noPattern: SetupGap; noLocation: SetupGap; noSignIn: SetupGap };
  /** Each place, its zone and rules, and whether HR has confirmed this year's and next year's calendar. */
  places: { id: string; name: string; zone: string; policyGroup: string | null; years: { year: number; confirmed: boolean }[] }[];
  /** Each group of leave rules: its starting point (`england-wales`, `germany`, `us`, …), how many rules, and a US group with no figure yet. */
  /** `limits` (S50 b): what the group's country preset does not model, in the reader's language; absent on an engine before it. */
  policyGroups: { id: string; preset: string | null; policies: number; defaultUnconfirmed: boolean; limits?: string[] }[];
  patterns: number;
  types: number;
  /** People on the books with an account. */
  linked: number;
}

// ── refusals ────────────────────────────────────────────────────────────────

export interface HrRefusal {
  /** The server's code: `CONFLICT`, `FORBIDDEN`, `VALIDATION_FAILED`, `LEAVE_*`, … */
  code: string;
  /** The people door's reason (`NO_ACCOUNT`, `ACCOUNT_STOPPED`, `NOT_SUPER_ADMIN`, …), when it gave one. */
  reason: string | null;
  status: number;
  message: string;
  details: Readonly<Record<string, unknown>>;
}

export type HrResult<T> = { ok: true; value: T } | { ok: false; refusal: HrRefusal };

/** The `children` of a tree create, by the app's table refs: one-to-one rows made with their parent, in one write. */
export type Children = Partial<Record<Table, Record<string, unknown>[]>>;

/** One row of a batch of creates: made, or refused with the server's code. `NOT_RUN` is a row the call ran out of time for, which may be sent again. */
export interface Made {
  index: number;
  ok: boolean;
  row?: Row;
  code?: string;
}

/** A file as Adminium stored it: its id, and the value its column takes. */
export interface StoredFile {
  id: string;
  ref: string;
  filename: string;
}

export interface HrDoor {
  /** A new row, with its one-to-one rows under it in the same write. Refused: the server's field codes. */
  create(table: Table, values: Record<string, unknown>, children?: Children): Promise<HrResult<Row>>;
  /** A change to a row. `seen` holds columns as the screen saw them, so a change made since is refused. */
  save(table: Table, id: Id, values: Record<string, unknown>, seen?: Record<string, unknown>): Promise<HrResult<Row>>;
  remove(table: Table, id: Id): Promise<HrResult<null>>;
  /** Many new rows, each judged on its own: a refused row never stops the next. At most 500 a call; the door asks in pages. */
  createMany(table: Table, rows: readonly Record<string, unknown>[]): Promise<HrResult<Made[]>>;
  /** A file for a table's file column, before its row exists: the row's create then holds `ref`, and Adminium attaches the file to it. */
  uploadFile(table: Table, column: string, file: Blob, filename: string): Promise<HrResult<StoredFile>>;

  /** Where each person's account stands. At most 100 rows a call; the door asks in pages. */
  access(rows: readonly string[]): Promise<PersonAccess[]>;
  /** One outcome per line. A refused line never stops the others. The role is the server's pick. */
  invite(lines: readonly InviteLine[]): Promise<InviteResult[]>;
  suspend(row: string): Promise<HrResult<{ state: AccessState }>>;
  signInLink(row: string, deliver: "mail" | "slip"): Promise<HrResult<IssuedLink>>;
  /** A Super Admin's own row: the one with their address that nobody holds, or a new one. */
  claimMe(name?: string): Promise<HrResult<{ row: string }>>;

  /** Sends a due notice that days may lapse now, instead of waiting for the daily job. */
  sendNotice(id: Id): Promise<HrResult<{ id: string; sent_at: string }>>;
  /** A fresh notice for the days a close held (`lot` is the held lot): the person can take them until `take_by`. */
  freshNotice(lot: Id): Promise<HrResult<FreshNotice>>;

  /** The accountant's leave report (A3): asked for, made by a job, opened only by whoever asked, for 24 hours. */
  report: {
    ask(from: string, to: string, locationIds?: readonly string[]): Promise<HrResult<{ id: string; status: string }>>;
    state(id: string): Promise<HrResult<ReportState>>;
    /** The file's address: the browser opens it with the session, and the server logs each download first. */
    downloadUrl(id: string): Promise<string>;
  };

  /** Bringing people in from a file (A6): upload, judge every line, then run it as a job. */
  importing: {
    upload(text: string): Promise<HrResult<Uploaded>>;
    /** Each header of the file to `<table>.<column>`, or null to leave it out. Refused whole when a header names a column no line may fill. */
    open(fileId: string, mapping: Readonly<Record<string, string | null>>): Promise<HrResult<{ id: string; report: { total: number; counts: ImportCounts } }>>;
    preview(id: string): Promise<HrResult<ImportPreview>>;
    run(id: string): Promise<HrResult<{ jobId: string }>>;
    job(jobId: string): Promise<HrResult<{ status: string; lastError: string | null }>>;
  };

  /** Get started's checks (A10): the four gaps, each place's confirmed years, each group of rules. */
  setup(): Promise<HrResult<SetupFacts>>;

  /** Annual leave taken by team in a period (D35), behind the app's switch: refused `LEAVE_TEAM_REPORT_OFF` while it is off. */
  absenceByTeam(from: string, to: string): Promise<HrResult<TeamReport>>;

  /**
   * Every row of an attached add-on's table that HR's role reads (a `tables`
   * grant): Holiday Calendars' public holidays. Null when the add-on is not
   * attached here, or the server names no table for it.
   */
  addOnRows(addOn: string, table: string): Promise<HrResult<Row[]> | null>;

  /** What the app records, who reads it and for how long, worked out when asked, in `locale` (A3, D39). */
  recordsStatement(locale: string): Promise<HrResult<RecordsStatement>>;

  runs: {
    preview(ask: RunAsk): Promise<HrResult<RunPage>>;
    read(id: string, cursor?: string): Promise<RunPage>;
    apply(id: string, lines?: readonly string[]): Promise<HrResult<RunApplied>>;
    undo(id: string, lines: readonly string[]): Promise<HrResult<RunUndone>>;
  };
}

// ── over the wire ───────────────────────────────────────────────────────────

export interface HrWire {
  connection(): Promise<string>;
  /** A table's real name in this install. */
  table(table: Table): string;
  get<T>(path: string): Promise<T>;
  send<T>(method: "POST" | "PATCH" | "DELETE", path: string, body?: unknown): Promise<T>;
  shaped(table: Table, row: Row): Row;
  /** What this desk keeps of a table is dropped, so the next read is fresh. */
  forget(table: Table): void;
  /** A raw body, which `send` (JSON) cannot carry: a CSV by default, or a file of its own type. */
  upload<T>(path: string, body: string | Blob, contentType?: string): Promise<T>;
  /** An attached add-on's table's real name here, or null when the add-on is not attached or names none. */
  addOnTable(addOn: string, table: string): string | null;
}

/** The install's key in the people door's routes. */
const APP = "hr";
const PAGE = 100;
/** The most rows one `one-by-one` call takes. */
const MANY = 500;

/** A 4xx is the server's answer to this request; a lost session, a rate limit and a 5xx are not. */
const isRefusal = (error: unknown): boolean => isApiError(error) && error.status >= 400 && error.status < 500 && error.status !== 401 && error.status !== 429;

async function refusable<T>(work: () => Promise<T>): Promise<HrResult<T>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (!isRefusal(error) || !isApiError(error)) throw error;
    const reason = error.params["reason"];
    return { ok: false, refusal: { code: error.code, reason: typeof reason === "string" ? reason : null, status: error.status, message: error.message, details: error.params } };
  }
}

export function makeHr(wire: HrWire): HrDoor {
  const seg = encodeURIComponent;
  const data = async (table: Table, rest = "") => `/api/v1/data/${seg(await wire.connection())}/${seg(wire.table(table))}${rest}`;
  const people = (rest: string) => `/api/v1/apps/${APP}/people${rest}`;
  const report = async (rest = "") => `/api/v1/leave/${seg(await wire.connection())}/accountant-report${rest}`;
  const runs = async (rest = "") => `/api/v1/leave/${seg(await wire.connection())}/runs${rest}`;
  const writing = async <T>(table: Table, work: () => Promise<T>): Promise<T> => {
    wire.forget(table);
    try {
      return await work();
    } finally {
      wire.forget(table);
    }
  };

  return {
    create: (table, values, children) =>
      refusable(() =>
        writing(table, async () => {
          const kids = children === undefined ? undefined : Object.fromEntries(Object.entries(children).map(([ref, rows]) => [ref, (rows ?? []).map((v) => ({ values: v }))]));
          for (const ref of Object.keys(children ?? {})) wire.forget(ref as Table);
          const reply = await wire.send<{ data: Row }>("POST", await data(table), kids === undefined ? { values } : { values, children: kids });
          return wire.shaped(table, reply.data);
        }),
      ),
    save: (table, id, values, seen) =>
      refusable(() =>
        writing(table, async () => {
          const reply = await wire.send<{ data: Row }>("PATCH", await data(table, `/${seg(String(id))}`), seen === undefined ? { values } : { values, seen });
          return wire.shaped(table, reply.data);
        }),
      ),
    remove: (table, id) =>
      refusable(() =>
        writing(table, async () => {
          await wire.send("DELETE", await data(table, `/${seg(String(id))}`));
          return null;
        }),
      ),

    createMany: (table, rows) =>
      refusable(() =>
        writing(table, async () => {
          const out: Made[] = [];
          for (let at = 0; at < rows.length; at += MANY) {
            const page = rows.slice(at, at + MANY);
            const reply = await wire.send<{ results: { index?: number; ok: boolean; data?: Row; error?: { code: string } }[] }>("POST", await data(table, "/one-by-one"), { creates: page });
            reply.results.forEach((one, i) => out.push({ index: at + (one.index ?? i), ok: one.ok, ...(one.data === undefined ? {} : { row: wire.shaped(table, one.data) }), ...(one.error === undefined ? {} : { code: one.error.code }) }));
          }
          return out;
        }),
      ),
    uploadFile: (table, column, file, filename) =>
      refusable(async () => {
        const query = new URLSearchParams({ filename, connectionId: await wire.connection(), table: wire.table(table), column });
        const reply = await wire.upload<{ data: { id: string; filename: string }; ref?: string }>(`/api/v1/files?${query.toString()}`, file, file.type === "" ? "application/octet-stream" : file.type);
        return { id: reply.data.id, filename: reply.data.filename, ref: reply.ref ?? reply.data.id };
      }),

    async access(rows) {
      const out: PersonAccess[] = [];
      for (let at = 0; at < rows.length; at += PAGE) {
        const page = rows.slice(at, at + PAGE);
        out.push(...(await wire.get<{ people: PersonAccess[] }>(people(`/access?rows=${seg(page.join(","))}`))).people);
      }
      return out;
    },
    async invite(lines) {
      const out: InviteResult[] = [];
      for (let at = 0; at < lines.length; at += PAGE) {
        const page = lines.slice(at, at + PAGE);
        try {
          out.push(...(await wire.send<{ results: InviteResult[] }>("POST", people("/invite"), { rows: page })).results);
        } catch (error) {
          // S52: a slip asked for somebody with a mailbox refuses the whole request (409 `HAS_MAILBOX`), and nothing of it
          // was made: each of its lines is refused for that reason, so the screen says why in words.
          const reason = isApiError(error) && error.status === 409 ? error.params["reason"] : undefined;
          if (typeof reason !== "string") throw error;
          out.push(...page.map((line): InviteResult => ({ row: line.row, outcome: "refused", reason })));
        }
      }
      return out;
    },
    suspend: (row) => refusable(() => wire.send<{ state: AccessState }>("POST", people(`/${seg(row)}/suspend`))),
    signInLink: (row, deliver) => refusable(() => wire.send<IssuedLink>("POST", people(`/${seg(row)}/sign-in-link`), { deliver })),
    claimMe: (name) => refusable(() => writing("employees", () => wire.send<{ row: string }>("POST", people("/claim-me"), name === undefined ? {} : { name }))),

    sendNotice: (id) => refusable(async () => (await wire.send<{ data: { id: string; sent_at: string } }>("POST", `/api/v1/leave/${seg(await wire.connection())}/expiry/${seg(String(id))}/send`)).data),
    freshNotice: (lot) =>
      refusable(async () => {
        wire.forget("expiry_notices");
        return (await wire.send<{ data: FreshNotice }>("POST", `/api/v1/leave/${seg(await wire.connection())}/expiry/${seg(String(lot))}/fresh`)).data;
      }),

    importing: {
      upload: (text) => refusable(async () => (await wire.upload<{ data: Uploaded }>("/api/v1/imports/upload", text)).data),
      open: (fileId, mapping) => refusable(() => wire.send<{ id: string; report: { total: number; counts: ImportCounts } }>("POST", people("/import"), { fileId, mapping })),
      preview: (id) => refusable(() => wire.get<ImportPreview>(people(`/import/${seg(id)}/preview`))),
      run: (id) =>
        refusable(async () => {
          for (const table of ["employees", "employment", "employment_terms", "positions", "departments"] as const) wire.forget(table);
          return wire.send<{ jobId: string }>("POST", people(`/import/${seg(id)}/run`));
        }),
      job: (jobId) => refusable(async () => (await wire.get<{ data: { status: string; lastError: string | null } }>(`/api/v1/jobs/${seg(jobId)}`)).data),
    },
    setup: () => refusable(async () => (await wire.get<{ data: SetupFacts }>(`/api/v1/leave/${seg(await wire.connection())}/setup`)).data),
    absenceByTeam: (from, to) => refusable(async () => (await wire.get<{ data: TeamReport }>(`/api/v1/leave/${seg(await wire.connection())}/absence-by-team?from=${seg(from)}&to=${seg(to)}`)).data),
    addOnRows: async (addOn, table) => {
      const real = wire.addOnTable(addOn, table);
      if (real === null) return null;
      return refusable(async () => {
        const rows: Row[] = [];
        const base = `/api/v1/data/${seg(await wire.connection())}/${seg(real)}`;
        // Pages of a hundred, as the desk reads its own tables, to a ceiling no calendar reaches.
        for (let offset = 0; offset < 50 * PAGE; offset += PAGE) {
          const got = await wire.get<{ data: Row[] }>(`${base}?limit=${String(PAGE)}&offset=${String(offset)}`);
          rows.push(...got.data);
          if (got.data.length < PAGE) break;
        }
        return rows;
      });
    },
    recordsStatement: (locale) => refusable(async () => (await wire.get<{ data: RecordsStatement }>(`/api/v1/apps/${APP}/records-statement?locale=${seg(locale)}`)).data),
    report: {
      ask: (from, to, locationIds) => refusable(async () => (await wire.send<{ data: { id: string; status: string } }>("POST", await report(), { from, to, ...(locationIds === undefined || locationIds.length === 0 ? {} : { locationIds }) })).data),
      state: (id) => refusable(async () => (await wire.get<{ data: ReportState }>(await report(`/${seg(id)}`))).data),
      downloadUrl: async (id) => report(`/${seg(id)}/download`),
    },
    runs: {
      preview: (ask) => refusable(async () => (await wire.send<{ data: RunPage }>("POST", await runs(), ask)).data),
      read: async (id, cursor) => (await wire.get<{ data: RunPage }>(await runs(`/${seg(id)}?limit=200${cursor === undefined ? "" : `&cursor=${seg(cursor)}`}`))).data,
      apply: (id, lines) => refusable(async () => (await wire.send<{ data: RunApplied }>("POST", await runs(`/${seg(id)}/apply`), lines === undefined ? {} : { lines })).data),
      undo: (id, lines) => refusable(async () => (await wire.send<{ data: RunUndone }>("POST", await runs(`/${seg(id)}/undo`), { lines })).data),
    },
  };
}
