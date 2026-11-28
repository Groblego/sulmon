import 'server-only'
import { PGlite } from '@electric-sql/pglite'
import { Pool } from 'pg'
import { mkdir } from 'node:fs/promises'
import { dirname } from 'node:path'
import type { Answers, Quote, Survey } from './domain'
import { demoSurveys } from './seed'
import { readOnlyPreview } from './runtime'

export type Entry = { id: string; user: string; email: string; status: '본인 신고 완료' | '승인'; answers: Answers; created: string }
export type Stored = Survey & {
  owner: string; order: Quote & { status: '테스트 결제 완료'; checkoutId?: string }; entries: Entry[];
  unpublishedAt?: string
  draw?: { winners: string[]; delivery: string; created: string }
}
type State = { surveys: Stored[] }
export type Query = (sql: string, args?: unknown[]) => Promise<{ rows: Record<string, unknown>[] }>
type Database = { query: Query; transaction: <T>(fn: (query: Query) => Promise<T>) => Promise<T> }

async function connect(): Promise<Database> {
  if (process.env.DATABASE_URL) {
    const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 3, connectionTimeoutMillis: 5000 })
    return {
      query: (sql, args) => pool.query(sql, args),
      async transaction(fn) {
        const client = await pool.connect()
        try {
          await client.query('BEGIN')
          const result = await fn((sql, args) => client.query(sql, args))
          await client.query('COMMIT')
          return result
        } catch (error) {
          await client.query('ROLLBACK')
          throw error
        } finally {
          client.release()
        }
      }
    }
  }
  if (process.env.NODE_ENV === 'production' && process.env.DEMO_MODE !== 'true') {
    throw new Error('DATABASE_URL is required outside explicit demo mode.')
  }
  const location = process.env.PGLITE_PATH || '.local/postgres'
  await mkdir(dirname(location), { recursive: true })
  const db = new PGlite(location)
  return {
    query: (sql, args) => db.query(sql, args),
    transaction: fn => db.transaction(tx => fn((sql, args) => tx.query(sql, args))),
  }
}

const globalDb = globalThis as typeof globalThis & { sulmonDb?: Promise<Database> }
function database() {
  return globalDb.sulmonDb ??= (async () => {
    const db = await connect()
    await db.query('CREATE SCHEMA IF NOT EXISTS sulmon_private')
    await db.query('CREATE TABLE IF NOT EXISTS sulmon_private.state (id integer PRIMARY KEY, data jsonb NOT NULL)')
    await db.query('INSERT INTO sulmon_private.state (id, data) VALUES (1, $1) ON CONFLICT (id) DO NOTHING',
      [JSON.stringify({ surveys: (process.env.SEED_DEMO === 'true' || (!process.env.DATABASE_URL && process.env.SEED_DEMO !== 'false')) ? demoSurveys() : [] })])
    await db.query(`CREATE TABLE IF NOT EXISTS sulmon_private.survey_archive (
      owner text NOT NULL, kind text NOT NULL, id text NOT NULL,
      data jsonb NOT NULL, updated timestamptz NOT NULL DEFAULT now(),
      PRIMARY KEY (owner, kind, id)
    )`)
    await db.query(`CREATE TABLE IF NOT EXISTS sulmon_private.survey_attachments (
      id text PRIMARY KEY, owner text NOT NULL, survey_id text,
      name text NOT NULL, kind text NOT NULL, mime text NOT NULL, content bytea NOT NULL,
      created timestamptz NOT NULL DEFAULT now()
    )`)
    await db.query(`CREATE TABLE IF NOT EXISTS sulmon_private.survey_checkout (
      id text PRIMARY KEY, owner text NOT NULL, draft jsonb NOT NULL, quote jsonb NOT NULL,
      status text NOT NULL CHECK (status IN ('pending', 'failed', 'cancelled', 'paid')),
      updated timestamptz NOT NULL DEFAULT now()
    )`)
    return db
  })().catch(error => {
    delete globalDb.sulmonDb
    throw error
  })
}
export async function readState(): Promise<State> {
  if (readOnlyPreview()) return { surveys: demoSurveys() }
  const result = await (await database()).query('SELECT data FROM sulmon_private.state WHERE id = 1')
  return result.rows[0].data as State
}
export async function updateState<T>(fn: (state: State, query: Query) => T | Promise<T>): Promise<T> {
  if (readOnlyPreview()) throw new Error('저장하려면 데이터베이스 연결이 필요합니다.')
  return (await database()).transaction(async query => {
    const result = await query('SELECT data FROM sulmon_private.state WHERE id = 1 FOR UPDATE')
    const state = result.rows[0].data as State
    const value = await fn(state, query)
    await query('UPDATE sulmon_private.state SET data = $1 WHERE id = 1', [JSON.stringify(state)])
    return value
  })
}
export function publicSurvey(s: Stored): Survey {
  const { id, title, category, description, minutes, deadline, mode, url, questions, prize, winners, created, attachments } = s
  return { id, title, category, description, minutes, deadline, mode, url, questions, prize, winners, created, attachments }
}

export async function archiveQuery(sql: string, args: unknown[]) {
  if (readOnlyPreview()) throw new Error('보관함을 사용하려면 데이터베이스 연결이 필요합니다.')
  return (await database()).query(sql, args)
}

const authSchema = globalThis as typeof globalThis & { sulmonEmailSchema?: Promise<Database> }

export async function authTransaction<T>(fn: (query: Query) => Promise<T>) {
  const db = await (authSchema.sulmonEmailSchema ??= database().then(async database => {
    await database.transaction(async query => {
      // Coordinate first-run schema creation across concurrent server instances.
      await query('SELECT pg_advisory_xact_lock(1710548242)')
      await query(`CREATE TABLE IF NOT EXISTS sulmon_private.email_accounts (
        id text PRIMARY KEY, email text NOT NULL UNIQUE
      )`)
      await query(`CREATE TABLE IF NOT EXISTS sulmon_private.email_challenges (
        email text PRIMARY KEY, challenge text NOT NULL, code_hash text,
        expires_at bigint NOT NULL, sent_at bigint NOT NULL, window_start bigint NOT NULL,
        requests integer NOT NULL, attempts integer NOT NULL
      )`)
      await query(`CREATE TABLE IF NOT EXISTS sulmon_private.email_rate (
        bucket text PRIMARY KEY, requests integer NOT NULL
      )`)
      await query(`CREATE TABLE IF NOT EXISTS sulmon_private.email_sessions (
        token_hash text PRIMARY KEY, account_id text NOT NULL REFERENCES sulmon_private.email_accounts(id),
        expires_at bigint NOT NULL
      )`)
    })
    return database
  }).catch(error => {
    delete authSchema.sulmonEmailSchema
    throw error
  }))
  return db.transaction(fn)
}
