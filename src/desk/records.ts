/**
 * "What this app records" (E39): the server's statement of what it keeps, for
 * how long and who reads it (S24 e, D39), generated at read time from the live
 * grants and the retention in force. Every `words` field and `always[].text`
 * comes ready to show in the language asked for; the desk adds no claim.
 *
 * `GET /api/v1/apps/:key/records-statement?locale=`. An Adminium without the
 * route answers 404, and the desk says the list is still to come.
 */

export interface RecordsClass {
  key: string;
  label: string;
  what?: string;
  tables?: string[];
  keep?: { n: number; unit: string } | null;
  changed?: unknown;
  then?: string | null;
  law?: string | null;
  words: { keep?: string | null; then?: string | null; law?: string | null };
}

export interface RecordsTable {
  ref: string;
  label: string;
  class?: string | null;
  named?: boolean;
  logged?: boolean;
  private?: boolean;
  readers?: { role: string; name: string; rows: string; columns: unknown }[];
  words: { readers?: string | null; keep?: string | null; notes?: string[] };
}

export interface RecordsServerItem {
  key: string;
  keep?: unknown;
  untilRead?: boolean;
  floor?: unknown;
  readers?: unknown[];
  alsoYou?: boolean;
  words: { what?: string | null; keep?: string | null; readers?: string | null };
}

export interface RecordsStatement {
  app: string;
  installId?: string | null;
  connectionId?: string | null;
  name: string;
  locale: string;
  at: string;
  classes: RecordsClass[];
  tables: RecordsTable[];
  server: RecordsServerItem[];
  always: { key: string; text: string }[];
}
