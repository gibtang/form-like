import { ObjectId, type Db } from "mongodb";
import { __setDbFactoryForTests } from "@/lib/db";

/**
 * In-memory Db covering exactly the surface lib/models.ts exercises
 * (equality + $in/$gt/$lt/$ne/$exists filters, $set/$setOnInsert/$inc/$unset
 * updates, sort/limit/projection). The API contract tests run the REAL route
 * handlers against this; no Mongo server is involved.
 */
type Doc = Record<string, unknown> & { _id: ObjectId };

const deepEqual = (a: unknown, b: unknown): boolean => {
  if (a instanceof ObjectId) return b instanceof ObjectId && a.equals(b);
  if (b instanceof ObjectId) return false;
  if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((v, i) => deepEqual(v, b[i]));
  if (a && b && typeof a === "object" && typeof b === "object") {
    const ka = Object.keys(a as object), kb = Object.keys(b as object);
    return ka.length === kb.length && ka.every((k) => deepEqual((a as Doc)[k], (b as Doc)[k]));
  }
  return a === b;
};

function matchesFilter(doc: Doc, filter: Record<string, unknown>): boolean {
  return Object.entries(filter).every(([key, condition]) => {
    if (key === "$or") {
      return (condition as Record<string, unknown>[]).some((sub) => matchesFilter(doc, sub));
    }
    const value = key.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Doc)[part] : undefined), doc);
    if (condition && typeof condition === "object" && !Array.isArray(condition) && !(condition instanceof ObjectId) && !(condition instanceof Date)
      && Object.keys(condition).some((op) => op.startsWith("$"))) {
      return Object.entries(condition as Record<string, unknown>).every(([op, operand]) => {
        switch (op) {
          case "$in": return (operand as unknown[]).some((entry) => deepEqual(value, entry) || (Array.isArray(value) && value.some((v) => deepEqual(v, entry))));
          case "$ne": return !deepEqual(value, operand);
          case "$gt": return (value as number) > (operand as number);
          case "$gte": return (value as number) >= (operand as number);
          case "$lt": return (value as number) < (operand as number);
          case "$lte": return (value as number) <= (operand as number);
          case "$exists": return operand ? value !== undefined : value === undefined;
          default: throw new Error(`fake db: unsupported operator ${op}`);
        }
      });
    }
    return deepEqual(value, condition);
  });
}

function applyUpdate(doc: Doc, update: Record<string, unknown>): Doc {
  const next: Doc = { ...doc };
  const $set = update.$set as Record<string, unknown> | undefined;
  const $inc = update.$inc as Record<string, unknown> | undefined;
  const $unset = update.$unset as Record<string, unknown> | undefined;
  const $setOnInsert = update.$setOnInsert as Record<string, unknown> | undefined;
  if ($set) for (const [k, v] of Object.entries($set)) setPath(next, k, v);
  if ($inc) for (const [k, v] of Object.entries($inc)) setPath(next, k, ((next[k] as number) ?? 0) + (v as number));
  if ($unset) for (const k of Object.keys($unset)) delete next[k];
  if ($setOnInsert) for (const [k, v] of Object.entries($setOnInsert)) if (next[k] === undefined) setPath(next, k, v);
  return next;
}

function setPath(doc: Doc, key: string, value: unknown): void {
  const parts = key.split(".");
  let cursor: Doc = doc;
  for (const part of parts.slice(0, -1)) {
    if (typeof cursor[part] !== "object" || cursor[part] === null) cursor[part] = {};
    cursor = cursor[part] as Doc;
  }
  cursor[parts[parts.length - 1]!] = value;
}

const store = new Map<string, Doc[]>();

export function fakeCollection(name: string) {
  const docs = (): Doc[] => {
    if (!store.has(name)) store.set(name, []);
    return store.get(name)!;
  };
  return {
    async findOne(filter: Record<string, unknown>, opts: { projection?: Record<string, unknown> } = {}) {
      const found = docs().find((doc) => matchesFilter(doc, filter));
      return found ? project(found, opts.projection) : null;
    },
    find(filter: Record<string, unknown>, opts: { sort?: Record<string, 1 | -1>; limit?: number; projection?: Record<string, unknown> } = {}) {
      const exec = async () => {
        let rows = docs().filter((doc) => matchesFilter(doc, filter));
        if (opts.sort) {
          for (const [key, dir] of Object.entries(opts.sort).reverse()) {
            rows = [...rows].sort((a, b) => {
              const av = key.split(".").reduce<unknown>((acc, part) => (acc as Doc)?.[part], a) as number | Date;
              const bv = key.split(".").reduce<unknown>((acc, part) => (acc as Doc)?.[part], b) as number | Date;
              const an = av instanceof Date ? av.getTime() : (av as number) ?? 0;
              const bn = bv instanceof Date ? bv.getTime() : (bv as number) ?? 0;
              return dir === 1 ? (an < bn ? -1 : an > bn ? 1 : 0) : (an > bn ? -1 : an < bn ? 1 : 0);
            });
          }
        }
        if (opts.limit !== undefined) rows = rows.slice(0, opts.limit);
        return rows.map((row) => project(row, opts.projection));
      };
      return {
        toArray: exec,
        then: (onFulfilled?: (value: Doc[]) => unknown, onRejected?: (reason: unknown) => unknown) =>
          exec().then(onFulfilled, onRejected),
      };
    },
    async insertOne(doc: Doc) {
      // The real driver assigns _id when absent (Model.create relies on it).
      const stored = doc._id instanceof ObjectId ? doc : ({ ...doc, _id: new ObjectId() } as Doc);
      docs().push(stored);
      return { insertedId: stored._id, acknowledged: true };
    },
    async updateOne(filter: Record<string, unknown>, update: Record<string, unknown>, opts: { upsert?: boolean } = {}) {
      const existing = docs().find((doc) => matchesFilter(doc, filter));
      if (existing) {
        Object.assign(existing, applyUpdate(existing, update));
        return { matchedCount: 1, modifiedCount: 1, acknowledged: true };
      }
      if (opts.upsert) {
        let seed: Doc = { _id: new ObjectId() };
        const $setOnInsert = update.$setOnInsert as Record<string, unknown> | undefined;
        if ($setOnInsert) seed = { ...seed, ...$setOnInsert } as Doc;
        seed = applyUpdate(seed, update);
        docs().push(seed);
        return { matchedCount: 0, modifiedCount: 0, upsertedId: seed._id, acknowledged: true };
      }
      return { matchedCount: 0, modifiedCount: 0, acknowledged: true };
    },
    async findOneAndUpdate(filter: Record<string, unknown>, update: Record<string, unknown>, opts: { returnDocument?: "before" | "after"; upsert?: boolean; projection?: Record<string, unknown> } = {}) {
      const existing = docs().find((doc) => matchesFilter(doc, filter));
      if (!existing) {
        if (!opts.upsert) return null;
        await this.updateOne(filter, update, { upsert: true });
        return this.findOne(filter, { projection: opts.projection });
      }
      const updated = applyUpdate(existing, update);
      if (opts.returnDocument === "after") Object.assign(existing, updated);
      return project(existing, opts.projection);
    },
    async deleteOne(filter: Record<string, unknown>) {
      const rows = docs();
      const index = rows.findIndex((doc) => matchesFilter(doc, filter));
      if (index === -1) return { deletedCount: 0, acknowledged: true };
      rows.splice(index, 1);
      return { deletedCount: 1, acknowledged: true };
    },
    async deleteMany(filter: Record<string, unknown>) {
      const rows = docs();
      const keep = rows.filter((doc) => !matchesFilter(doc, filter));
      const deleted = rows.length - keep.length;
      store.set(name, keep);
      return { deletedCount: deleted, acknowledged: true };
    },
    async countDocuments(filter: Record<string, unknown>) {
      return docs().filter((doc) => matchesFilter(doc, filter)).length;
    },
  };
}

function project(doc: Doc, projection: Record<string, unknown> | undefined): Doc {
  if (!projection) return doc;
  const include = Object.entries(projection).filter(([, v]) => v === 1).map(([k]) => k);
  const out: Doc = { _id: doc._id };
  for (const key of include) out[key] = doc[key];
  return out;
}

/** Installs the fake db; returns a reset handle for test isolation. */
export function installFakeDb(): { reset(): void } {
  __setDbFactoryForTests(async () => ({ collection: fakeCollection }) as unknown as Db);
  return { reset: () => store.clear() };
}
