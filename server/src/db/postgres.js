// Pilote Postgres (web / Vercel + Supabase).
// Même interface async que le pilote SQLite : { get, all, run, transaction }.
// Le schéma est géré séparément par les migrations Supabase (migration/schema.sql),
// pas créé à la volée ici (contrairement à SQLite en local).
import postgres from 'postgres';

const client = postgres(process.env.DATABASE_URL, {
  ssl: 'require',
  // Mode transaction du pooler Supabase : connexions courtes, adapté au serverless.
  prepare: false,
});

// Les requêtes de l'application utilisent des placeholders "?" (style SQLite) ;
// on les convertit en "$1, $2, ..." (style Postgres) avant exécution.
function toPgSql(sql) {
  let i = 0;
  return sql.replace(/\?/g, () => `$${++i}`);
}

async function get(sql, params = []) {
  const rows = await client.unsafe(toPgSql(sql), params);
  return rows[0];
}

async function all(sql, params = []) {
  return client.unsafe(toPgSql(sql), params);
}

// INSERT/UPDATE/DELETE. Pour un INSERT sans RETURNING explicite, on en ajoute
// un afin d'émuler lastInsertRowid (comme better-sqlite3).
async function run(sql, params = []) {
  const isInsert = /^\s*INSERT\b/i.test(sql);
  const hasReturning = /\bRETURNING\b/i.test(sql);
  const finalSql = isInsert && !hasReturning ? `${sql} RETURNING id` : sql;
  const rows = await client.unsafe(toPgSql(finalSql), params);
  return {
    lastInsertRowid: isInsert && rows[0] ? rows[0].id : undefined,
    changes: rows.count ?? rows.length,
  };
}

// Transaction Postgres réelle (BEGIN/COMMIT/ROLLBACK gérés par postgres.js).
async function transaction(fn) {
  return client.begin((txClient) => {
    const tx = {
      get: async (sql, params = []) => (await txClient.unsafe(toPgSql(sql), params))[0],
      all: async (sql, params = []) => txClient.unsafe(toPgSql(sql), params),
      run: async (sql, params = []) => {
        const isInsert = /^\s*INSERT\b/i.test(sql);
        const hasReturning = /\bRETURNING\b/i.test(sql);
        const finalSql = isInsert && !hasReturning ? `${sql} RETURNING id` : sql;
        const rows = await txClient.unsafe(toPgSql(finalSql), params);
        return {
          lastInsertRowid: isInsert && rows[0] ? rows[0].id : undefined,
          changes: rows.count ?? rows.length,
        };
      },
    };
    return fn(tx);
  });
}

export default { get, all, run, transaction };
