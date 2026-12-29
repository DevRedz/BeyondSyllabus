/**
 * In-memory stand-in for the Supabase client. It really applies filters, so a
 * route that forgets `.eq("user_id", …)` changes another user's rows and fails.
 */
export type Row = Record<string, unknown>;
type Result = { data: unknown; error: { message: string } | null; count?: number };

export class FakeSupabase {
  /** Tables whose writes should fail, to test error handling. */
  failWrites = new Set<string>();
  private nextId = 1;

  constructor(public tables: Record<string, Row[]>) {}

  from(table: string) {
    this.tables[table] ??= [];
    return new Query(this, table);
  }

  newId() {
    return `generated-${this.nextId++}`;
  }
}

class Query implements PromiseLike<Result> {
  private filters: Array<(row: Row) => boolean> = [];
  private action: "select" | "insert" | "update" | "delete" | "upsert" = "select";
  private values: Row[] = [];
  private conflictKeys: string[] = [];
  private single = false;
  private slice: [number, number] = [0, Infinity];

  constructor(private db: FakeSupabase, private table: string) {}

  select() { return this; }
  order() { return this; }
  eq(column: string, value: unknown) { return this.where((row) => row[column] === value); }
  in(column: string, values: unknown[]) { return this.where((row) => values.includes(row[column])); }
  is(column: string, value: unknown) { return this.where((row) => (row[column] ?? null) === value); }
  limit(count: number) { this.slice = [0, count]; return this; }
  range(from: number, to: number) { this.slice = [from, to + 1]; return this; }
  maybeSingle() { this.single = true; return this; }

  insert(values: Row | Row[]) { return this.write("insert", values); }
  update(values: Row) { return this.write("update", values); }
  delete() { return this.write("delete", []); }
  upsert(values: Row | Row[], options: { onConflict: string }) {
    this.conflictKeys = options.onConflict.split(",");
    return this.write("upsert", values);
  }

  then<A = Result, B = never>(
    resolve?: ((value: Result) => A | PromiseLike<A>) | null,
    reject?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ) {
    return Promise.resolve().then(() => this.run()).then(resolve, reject);
  }

  private where(filter: (row: Row) => boolean) {
    this.filters.push(filter);
    return this;
  }

  private write(action: typeof this.action, values: Row | Row[]) {
    this.action = action;
    this.values = Array.isArray(values) ? values : [values];
    return this;
  }

  private run(): Result {
    const rows = this.db.tables[this.table];
    if (this.action !== "select" && this.db.failWrites.has(this.table)) {
      return { data: null, error: { message: `${this.table} is unavailable` } };
    }
    const matches = rows.filter((row) => this.filters.every((filter) => filter(row)));
    let result = matches;
    if (this.action === "update") matches.forEach((row) => Object.assign(row, this.values[0]));
    if (this.action === "delete") {
      this.db.tables[this.table] = rows.filter((row) => !matches.includes(row));
    }
    if (this.action === "insert" || this.action === "upsert") {
      result = this.values.map((value) => {
        const existing = this.action === "upsert"
          ? rows.find((row) => this.conflictKeys.every((key) => row[key] === value[key]))
          : undefined;
        if (existing) return Object.assign(existing, value);
        const row = { id: this.db.newId(), ...value };
        rows.push(row);
        return row;
      });
    }
    const page = result.slice(...this.slice);
    return { data: this.single ? page[0] ?? null : page, error: null, count: result.length };
  }
}
