/**
 * Import, step 1: people (comp D24), as pure answers. The file's headers are
 * matched to the columns a line may fill (`<table>.<column>`); the server
 * judges every line and says what a run would do. Nothing here decides who is
 * new, who is there already or whose line is refused.
 */
import type { ImportLine, ImportPreview } from "../../../hr/door.ts";
import type { DeskKey } from "../../../i18n/index.ts";

/** What a header can fill, in the order the mapping lists them. */
export const TARGETS = [
  "employees.name",
  "employees.preferred_name",
  "employees.work_email",
  "employees.staff_ref",
  "employees.manager_id",
  "employees.location_id",
  "employees.position_id",
  "positions.department_id",
  "employment.start_date",
  "employment_terms.pattern_id",
  "employment_terms.share",
] as const;
export type Target = (typeof TARGETS)[number];

export const TARGET_KEY: Record<Target, DeskKey> = {
  "employees.name": "import.to.name",
  "employees.preferred_name": "import.to.preferred",
  "employees.work_email": "import.to.email",
  "employees.staff_ref": "import.to.ref",
  "employees.manager_id": "import.to.manager",
  "employees.location_id": "import.to.place",
  "employees.position_id": "import.to.position",
  "positions.department_id": "import.to.team",
  "employment.start_date": "import.to.started",
  "employment_terms.pattern_id": "import.to.pattern",
  "employment_terms.share": "import.to.share",
};

/** Header words, in English and the desk's other languages, for each target. A header no list names is left out. */
const GUESSES: Record<Target, readonly string[]> = {
  "employees.name": ["name", "full name", "person", "employee", "nom", "jméno", "navn", "姓名", "الاسم"],
  "employees.preferred_name": ["preferred name", "known as", "rufname"],
  "employees.work_email": ["email", "e-mail", "work email", "work e-mail", "mail", "e-mail-adresse"],
  "employees.staff_ref": ["staff ref", "staff number", "employee number", "personalnummer", "ref"],
  "employees.manager_id": ["manager", "führungskraft", "line manager", "reports to"],
  "employees.location_id": ["place", "location", "office", "site", "ort", "standort"],
  "employees.position_id": ["position", "job", "job title", "title", "role", "stelle", "rolle"],
  "positions.department_id": ["team", "department", "abteilung", "dept"],
  "employment.start_date": ["started", "start", "start date", "first day", "beginn", "eintritt"],
  "employment_terms.pattern_id": ["pattern", "work pattern", "arbeitsmuster"],
  "employment_terms.share": ["share", "fte"],
};

const norm = (h: string) => h.trim().toLowerCase().replace(/[_\s]+/g, " ");

/** The first fill of each header, by its words; a target is taken once. */
export function guessMapping(headers: readonly string[]): Record<string, Target | null> {
  const taken = new Set<Target>();
  const out: Record<string, Target | null> = {};
  for (const header of headers) {
    const h = norm(header);
    const hit = TARGETS.find((t) => !taken.has(t) && GUESSES[t].includes(h)) ?? null;
    if (hit !== null) taken.add(hit);
    out[header] = hit;
  }
  return out;
}

export type MappingProblem = "noKey" | "twice";
/** The mapping's problems before it is sent: a file must bring a key (work e-mail or staff ref), and fill each column once. */
export function mappingProblems(mapping: Readonly<Record<string, Target | null>>): MappingProblem[] {
  const used = Object.values(mapping).filter((t): t is Target => t !== null);
  const out: MappingProblem[] = [];
  if (!used.includes("employees.work_email") && !used.includes("employees.staff_ref")) out.push("noKey");
  if (new Set(used).size !== used.length) out.push("twice");
  return out;
}

export interface RowIssue {
  line: number;
  tone: "danger" | "info" | "pos";
  key: DeskKey;
  params: Record<string, string | number>;
}

/** What the comp's "By row" card says for each line that needs a word: refused, waiting on a manager below, or a manager found further down. */
export function issuesOf(preview: ImportPreview): RowIssue[] {
  const out: RowIssue[] = [];
  for (const l of preview.lines) {
    // The comp counts the header as row 1: line 1 of the data is row 2.
    const row = l.line + 1;
    if (l.outcome === "refused") out.push({ line: l.line, tone: "danger", key: refusedKey(l), params: { row, column: l.column ?? "", detail: l.detail ?? "" } });
    else if (l.outcome === "waiting") out.push({ line: l.line, tone: "info", key: "import.issue.waiting", params: { row, on: (l.waitingOn ?? 0) + 1 } });
    else if (l.manager !== undefined && "line" in l.manager && l.manager.line > l.line) out.push({ line: l.line, tone: "pos", key: "import.issue.managerBelow", params: { row, on: l.manager.line + 1 } });
  }
  return out;
}

function refusedKey(l: ImportLine): DeskKey {
  switch (l.reason) {
    case "DUPLICATE_KEY":
    case "KEYS_DISAGREE":
      return "import.issue.duplicate";
    case "NO_KEY":
      return "import.issue.noKey";
    case "NOT_FOUND":
      return "import.issue.notFound";
    case "MANAGER_NOT_FOUND":
    case "MANAGER_AMBIGUOUS":
      return "import.issue.noManager";
    case "MANAGER_IS_A_NAME":
      return "import.issue.managerName";
    case "MANAGER_LOOP":
    case "MANAGES_SELF":
      return "import.issue.managerLoop";
    case "NO_FIRST_DATE":
      return "import.issue.noStart";
    default:
      return l.column === undefined ? "import.issue.refused" : "import.issue.refusedColumn";
  }
}

/** New departments and positions a run would make, by name. */
export function willMake(preview: ImportPreview): { departments: string[]; positions: string[] } {
  const by = (ref: string) => (preview.willCreate[ref] ?? []).map((x) => x.name);
  return { departments: by("departments"), positions: by("positions") };
}

/** A run brings in what is new or changes a manager; nothing to run when every line is refused or already here unchanged. */
export const runnable = (preview: ImportPreview): boolean => preview.counts.new + preview.counts.waiting > 0 || preview.needsUpdate.length > 0;
