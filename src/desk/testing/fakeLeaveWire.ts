/**
 * A typed stand-in for the leave client's wire, for tests and the preview.
 * Shipped code never imports anything under `testing/`.
 *
 * It records every call, and answers from what a test put on it: a reply, or a
 * refusal in the shape Adminium's error envelope turns into an `ApiError`.
 */
import type { Table } from "../door.ts";
import type { LeaveWire } from "../leave.ts";
import { ApiError, type Row } from "../wire.ts";

export interface WireCall {
  method: "GET" | "POST" | "DELETE";
  path: string;
  body: unknown;
}

export type FakeAnswer = { data: unknown } | { refuse: { status: number; code: string; message?: string; details?: Record<string, unknown> } };

export class FakeLeaveWire implements LeaveWire {
  readonly calls: WireCall[] = [];
  private readonly answers = new Map<string, FakeAnswer>();
  private readonly connectionId: string;

  constructor(connectionId = "c1") {
    this.connectionId = connectionId;
  }

  /** The answer to `METHOD /full/path` (the query string included). */
  answer(method: WireCall["method"], path: string, answer: FakeAnswer): this {
    this.answers.set(`${method} ${path}`, answer);
    return this;
  }

  private reply<T>(method: WireCall["method"], path: string, body: unknown): T {
    this.calls.push({ method, path, body });
    const answer = this.answers.get(`${method} ${path}`);
    if (answer === undefined) throw new Error(`The fake has no answer for ${method} ${path}`);
    if ("refuse" in answer) throw new ApiError(answer.refuse.status, answer.refuse.code, answer.refuse.message ?? answer.refuse.code, answer.refuse.details ?? {});
    return answer.data as T;
  }

  connection(): Promise<string> {
    return Promise.resolve(this.connectionId);
  }
  table(table: Table): string {
    return `hr_${table}`;
  }
  get<T>(path: string): Promise<T> {
    return Promise.resolve().then(() => this.reply<T>("GET", path, undefined));
  }
  send<T>(method: "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
    return Promise.resolve().then(() => this.reply<T>(method, path, body));
  }
  relation(child: Table, column: string): Promise<string> {
    return Promise.resolve(`rel:${child}.${column}`);
  }
  shaped(_table: Table, row: Row): Row {
    return row;
  }
}
