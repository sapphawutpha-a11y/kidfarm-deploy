// Minimal Cloudflare D1 API shim over node:sqlite for local tests (prepare/bind/first/run/all).
import { DatabaseSync } from 'node:sqlite';
export function makeD1(schemaSql) {
  const db = new DatabaseSync(':memory:');
  db.exec(schemaSql);
  return {
    prepare(sql) {
      let args = [];
      const st = { bind(...a) { args = a; return st; },
        async first() { const r = db.prepare(sql).get(...args); return r ? { ...r } : null; },
        async all() { return { results: db.prepare(sql).all(...args).map(r => ({ ...r })) }; },
        async run() { const r = db.prepare(sql).run(...args); return { meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } }; } };
      return st;
    },
  };
}
