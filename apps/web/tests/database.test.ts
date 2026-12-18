import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
const ids = {
  admin: "00000000-0000-4000-8000-000000000001",
  a: "00000000-0000-4000-8000-000000000002",
  b: "00000000-0000-4000-8000-000000000003",
  stranger: "00000000-0000-4000-8000-000000000004",
};
test("database: RLS, consent, history, upload, blocking and account guards", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;
 create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}',raw_app_meta_data jsonb default '{}',encrypted_password text,updated_at timestamptz default now());
 create table auth.sessions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade);
 create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
 create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),''),'{}')::jsonb$$;
 grant usage on schema auth to authenticated;grant execute on function auth.uid() to authenticated;
 create publication supabase_realtime;`);
    await db.exec(
      await readFile(
        new URL(
          "../../../supabase/migrations/202612180001_stellora.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    await db.exec(
      await readFile(
        new URL(
          "../../../supabase/migrations/202612180002_session_security.sql",
          import.meta.url,
        ),
        "utf8",
      ),
    );
    for (const [label, id] of Object.entries(ids))
      await db.query("insert into auth.users(id,email) values($1,$2)", [
        id,
        label + "@example.test",
      ]);
    await db.exec(
      "insert into auth.sessions(id,user_id) select id,id from auth.users",
    );
    await db.exec(
      `update public.profiles set must_change_password=false;update public.profiles set role='admin' where id='${ids.admin}';`,
    );
    async function as<T>(id: string, fn: () => Promise<T>) {
      await db.exec("set role authenticated");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        id,
      ]);
      await db.query("select set_config('request.jwt.claims',$1,false)", [
        JSON.stringify({ session_id: id }),
      ]);
      try {
        return await fn();
      } finally {
        await db.exec("reset role");
      }
    }
    const scalar = async (sql: string) => {
      const r = await db.query<Record<string, unknown>>(sql);
      return Object.values(r.rows[0])[0] as string;
    };
    const family = await as(ids.a, () =>
      scalar("select public.family_action('create',label=>'Gia đình')"),
    );
    await as(ids.a, () =>
      db.query(
        "select public.family_action('invite',fid=>$1,label=>'b@example.test')",
        [family],
      ),
    );
    const invitation = await as(ids.b, () =>
      scalar("select id from public.invitations"),
    );
    await as(ids.b, () =>
      db.query("select public.family_action('accept',target=>$1)", [
        invitation,
      ]),
    );
    const did = await as(ids.a, () =>
      scalar("select public.device_action('register',label=>'Android A')"),
    );
    await as(ids.a, () =>
      db.query("select public.device_action('sharing',did=>$1,enabled=>true)", [
        did,
      ]),
    );
    const point = {
      id: "10000000-0000-4000-8000-000000000001",
      device_id: did,
      latitude: 10.7,
      longitude: 106.7,
      accuracy: 12,
      battery_level: 80,
      recorded_at: new Date().toISOString(),
    };
    await as(ids.a, () =>
      db.query("select public.upload_locations($1)", [JSON.stringify([point])]),
    );
    await as(ids.a, () =>
      db.query("select public.upload_locations($1)", [JSON.stringify([point])]),
    );
    assert.equal(
      await as(ids.a, () =>
        scalar("select count(*)::text from public.location_history"),
      ),
      "1",
      "retry must be idempotent",
    );
    assert.equal(
      await as(ids.b, () =>
        scalar("select count(*)::text from public.latest_locations"),
      ),
      "0",
      "joining must not enable sharing",
    );
    assert.equal(
      await as(ids.admin, () =>
        scalar("select count(*)::text from public.latest_locations"),
      ),
      "0",
      "admin has no location override",
    );
    await as(ids.a, () =>
      db.query(
        "select public.family_action('sharing',fid=>$1,location=>true)",
        [family],
      ),
    );
    assert.equal(
      await as(ids.b, () =>
        scalar("select count(*)::text from public.latest_locations"),
      ),
      "1",
    );
    assert.equal(
      await as(ids.b, () =>
        scalar("select count(*)::text from public.location_history"),
      ),
      "0",
      "history is separate consent",
    );
    await as(ids.a, () =>
      db.query(
        "select public.family_action('sharing',fid=>$1,location=>true,history=>true)",
        [family],
      ),
    );
    assert.equal(
      await as(ids.b, () =>
        scalar("select count(*)::text from public.location_history"),
      ),
      "1",
    );
    assert.equal(
      await as(ids.stranger, () =>
        scalar("select count(*)::text from public.location_history"),
      ),
      "0",
    );
    await assert.rejects(() =>
      as(ids.b, () =>
        db.query("select public.upload_locations($1)", [
          JSON.stringify([
            { ...point, id: "10000000-0000-4000-8000-000000000002" },
          ]),
        ]),
      ),
    );
    await assert.rejects(() =>
      as(ids.a, () => db.exec("update public.profiles set role='admin'")),
    );
    await assert.rejects(() =>
      as(ids.a, () => db.exec("select public.admin_rate_limit(auth.uid())")),
    );
    await assert.rejects(() =>
      as(ids.a, () => db.exec("select * from public.admin_audit_logs")),
    );
    await assert.rejects(() =>
      as(ids.a, () =>
        db.exec("select public.revoke_account_sessions(auth.uid())"),
      ),
    );
    // Updating metadata is not evidence of a password change.
    await db.query(
      "update public.profiles set must_change_password=true where id=$1",
      [ids.a],
    );
    await db.query(
      "update auth.users set raw_user_meta_data='{}',updated_at=now() where id=$1",
      [ids.a],
    );
    await assert.rejects(() =>
      as(ids.a, () => db.exec("select public.complete_password_change()")),
    );
    await db.query(
      "update auth.users set encrypted_password='changed' where id=$1",
      [ids.a],
    );
    await as(ids.a, () => db.exec("select public.complete_password_change()"));

    await db.query("update public.profiles set status='blocked' where id=$1", [
      ids.a,
    ]);
    assert.equal(
      await as(ids.a, () =>
        scalar("select count(*)::text from public.location_history"),
      ),
      "0",
      "old JWT blocked at RLS",
    );
    await assert.rejects(() =>
      as(ids.a, () =>
        db.query("select public.upload_locations($1)", [
          JSON.stringify([point]),
        ]),
      ),
    );
    assert.equal(
      await scalar("select count(*)::text from auth.sessions"),
      "3",
      "refresh sessions revoked",
    );
    await db.query("update public.profiles set status='active' where id=$1", [
      ids.a,
    ]);
    assert.equal(
      await scalar(
        `select sharing::text from public.devices where id='${did}'`,
      ),
      "false",
      "unlock must not share",
    );
    assert.equal(
      await scalar(
        `select share_location::text from public.family_members where user_id='${ids.a}'`,
      ),
      "false",
    );
    await db.query("insert into auth.sessions(id,user_id) values($1,$1)", [
      ids.a,
    ]);
    await assert.rejects(
      () => db.query("delete from auth.users where id=$1", [ids.admin]),
      "last admin protected",
    );
    await assert.rejects(
      () => db.query("delete from auth.users where id=$1", [ids.a]),
      "family owner protected",
    );
    await db.query("delete from auth.users where id=$1", [ids.b]);
    assert.equal(
      await scalar(
        `select count(*)::text from public.family_members where user_id='${ids.b}'`,
      ),
      "0",
    );
  } finally {
    await db.close();
  }
});
