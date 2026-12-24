import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { promisify } from "node:util";

// Always start a fresh cluster. Never use a connection URL or a service from .env.
const windows = process.platform === "win32";
const bin = process.env.PG_BIN || (windows ? "C:/Program Files/PostgreSQL/17/bin"
  : execFileSync("pg_config", ["--bindir"], { encoding: "utf8" }).trim());
const exe = name => join(bin, name + (windows ? ".exe" : ""));
assert.ok(existsSync(exe("initdb")), "Set PG_BIN to the PostgreSQL 15+ bin directory");
const listener = createServer().listen(0, "127.0.0.1");
await new Promise(resolve => listener.once("listening", resolve));
const port = String(listener.address().port);
await new Promise(resolve => listener.close(resolve));
const dir = mkdtempSync(join(tmpdir(), "habits-pg-"));
const cluster = join(dir, "data");
const password = randomUUID();
const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !k.startsWith("PG"))),
  PGHOST: "127.0.0.1", PGPORT: port, PGUSER: "postgres", PGDATABASE: "postgres",
  PGCLIENTENCODING: "UTF8", PGPASSWORD: password };
const options = { env, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"], maxBuffer: 10_000_000 };
function run(name, ...args) {
  if (name === "pg_ctl") return execFileSync(exe(name), args, { env, stdio: "ignore" });
  return execFileSync(exe(name), args, options).trim();
}
const args = ["-X", "-qAt", "-v", "ON_ERROR_STOP=1"];
const sql = (query, db = "postgres") => run("psql", ...args, "-d", db, "-c", query);
const script = path => run("psql", ...args, "-1", "-f", "supabase/" + path);
const owner = "10000000-1111-4111-8111-111111111111";
const second = owner.slice(0, -1) + "2";
const third = owner.slice(0, -1) + "3";
const habit = "20000000-1111-4111-8111-000000000001";
const as = (id, query) => "set role authenticated; set request.jwt.claim.sub='" + id + "'; " + query;
const records = "select user_id,habit_id,date,id,status,count,counts from public.habit_logs order by 1,2,3";
const inventory = readFileSync("supabase/inventory.sql", "utf8");
function command(kind, op = randomUUID(), expected = null, day = "2025-08-01", id = habit) {
  return `select public.apply_log_command('${id}','${day}','${op}',${expected ? "'" + expected + "'" : "null"},'${JSON.stringify(kind)}')`;
}
const bump = { kind: "increment", delta: 1 };
function backupAndVerify(name) {
  const archive = join(dir, name + ".dump");
  run("pg_dump", "-Fc", "-f", archive, "postgres");
  run("createdb", name);
  run("pg_restore", "-e", "-d", name, archive);
  assert.ok(sql(records, name) === sql(records), "restored records differ");
  assert.equal(sql(inventory, name), sql(inventory));
}
let started = false;
try {
  writeFileSync(join(dir, "pw"), password + "\n", { mode: 0o600 });
  run("initdb", "-D", cluster, "-U", "postgres", "--auth=scram-sha-256", "--pwfile=" + join(dir, "pw"),
    "--no-locale", "-E", "UTF8");
  run("pg_ctl", "-D", cluster, "-l", join(dir, "log"), "-o",
    "-p " + port + " -h 127.0.0.1" + (windows ? "" : " -k " + dir), "-w", "start");
  started = true;
  script("tests/bootstrap.sql");
  script("schema.sql");
  script("tests/fixtures.sql");
  const baseline = sql(records);
  const totals = sql(inventory);
  backupAndVerify("before_upgrade");
  console.log("3.1 · backup and restore verified", sql("select count(*), min(date), max(date) from habit_logs"));
  for (let pass = 1; pass <= 2; pass++) {
    for (const file of readdirSync("supabase/migrations").filter(f => f.endsWith(".sql")).sort()) script("migrations/" + file);
    for (const id of [owner, second, third]) sql(`select journal.prepare('${id}','America/Bogota')`);
    assert.ok(sql(records) === baseline, "source records changed");
    assert.equal(sql(inventory), totals);
    assert.equal(sql("select count(*) from habit_versions"), "14");
    assert.equal(sql("select count(*) from chains"), "2");
    assert.equal(sql("select count(*) from chain_habits"), "4");
    assert.equal(sql("select count(*) from chain_habits where position=2 and habit_id::text like '%003'"), "2");
    assert.equal(sql("select count(*) from counter_logs where value=10"), "180");
    assert.equal(sql("select count(*) from journal.issues"), "2");
    assert.equal(sql("select count(*) from habit_logs where version_id is null"), "0");
  }
  assert.throws(() => sql(`select journal.activate('${second}',true)`), /manual review/);
  for (const id of [owner, third]) sql(`select journal.activate('${id}',true)`);
  assert.equal(sql(as(owner, "select jsonb_array_length(journal_model()->'chains')")), "2");
  sql(as(owner,`insert into daily_notes (user_id,day,body) values ('${owner}',current_date,'demo')`));
  assert.equal(sql(as(second,"select count(*) from daily_notes")),"0");
  assert.equal(sql(as(second,"delete from daily_notes returning body")),"");
  assert.equal(sql(as(owner,"delete from daily_notes returning body")),"demo");
  assert.equal(sql("select has_table_privilege('anon','public.daily_notes','select')"),"f");
  sql(as(owner,`update profiles set preferences='{"other":true}' where id='${owner}'`));
  assert.equal(sql(as(owner,`select public.save_personal_preferences('{"home":"habitos"}')`)),"t");
  assert.equal(sql(as(owner,`select preferences @> '{"home":"habitos","other":true}' from profiles where id='${owner}'`)),"t");
  assert.equal(sql(as(second,`select count(*) from profiles where id='${owner}'`)),"0");
  assert.equal(sql(as(owner,`select public.save_personal_preferences('{"other":false}')`)),"f");
  console.log("9.2 · note isolation and profile preferences verified");
  console.log("R15 · two migrations, shared C, unresolved references and original values verified");
  assert.throws(() => sql(`insert into chain_habits(user_id,chain_id,habit_id,position,valid_from,valid_until)
    select user_id,chain_id,habit_id,position,valid_from+1,valid_from+2 from chain_habits limit 1`), /overlapping steps/);
  assert.equal(sql(as(owner, "select count(*) from habit_logs")), "2250");
  assert.equal(sql(as(owner, "select count(*) from habit_logs where habit_id::text like '%011'")), "450");
  assert.equal(sql(as(second, "select count(*) from habit_logs")), "1");
  assert.equal(sql(as(second, "select count(*) from chains")), "0");
  assert.equal(sql(as(second, `update habits set name='Other' where id='${habit}' returning id`)), "");
  assert.throws(() => sql(as(third, `update habits set next_habit_id='${habit}'`)), /owner_next/);
  assert.throws(() => sql(as(second, `insert into habit_logs(user_id,habit_id,date,status) values('${second}','${habit}','2025-06-10','done')`)), /owner_habit/);
  assert.throws(() => sql(as(third, command(bump))), /unknown habit/);
  assert.throws(() => sql(as(owner, "update habits set days_active='{0}'")), /invalid habit/);
  assert.equal(sql(as(owner, "delete from habit_logs returning id")), "");
  const summary = JSON.parse(sql(as(owner, "select journal_summary('2025-04-01')")));
  assert.deepEqual(Object.values(summary).map(dates => Object.keys(dates).length).sort(),
    [...Array(10).fill(180),450]);
  assert.equal(sql(as(second, "select journal_summary('2025-04-01') is null")), "t");
  assert.equal(sql(as(third, "select journal_summary('2025-04-01')")), "{}");
  console.log("R13/R14 · ownership, RLS and 10 × 180 + 450 entries verified");

  const first = command(bump);
  const parallel = query => promisify(execFile)(exe("psql"), [...args, "-c", as(owner, query)], options);
  const results = await Promise.all([parallel(first), parallel(command(bump))]);
  const responses = results.map(r => JSON.parse(r.stdout));
  assert.deepEqual(responses.map(r => r.row.count).sort(), [1,2]);
  assert.deepEqual(JSON.parse(sql(as(owner, first))), responses[0]);
  assert.equal(sql("select count from habit_logs where date='2025-08-01'"), "2");
  const stale = responses.find(r => r.row.count === 1).row.revision;
  const latest = responses.find(r => r.row.count === 2).row.revision;
  assert.equal(JSON.parse(sql(as(owner, command({ kind: "clear" }, randomUUID(), stale)))).error, "conflict");
  const clear = randomUUID();
  sql(as(owner, command({ kind: "clear" }, clear, latest)));
  const undo = command({ kind: "undo", undoOf: clear });
  assert.equal(JSON.parse(sql(as(owner, undo))).row.count, 2);
  assert.equal(JSON.parse(sql(as(owner, command({ kind: "undo", undoOf: clear })))).error, "conflict");
  console.log("R12 · concurrent increments, retry, conflict and undo verified");

  const versioned = habit.slice(0, -1) + "2";
  sql(`select journal.snapshot_habit(h,'2025-01-01',false) from habits h where id='${versioned}';
    update habits set target_count=10 where id='${versioned}';
    update habit_versions set valid_from='2025-02-01' where habit_id='${versioned}' and target_count=10`);
  for (const [month, status] of [["01","done"],["02","missed"]]) {
    let result;
    for (let i = 0; i < 5; i++) result = JSON.parse(sql(as(owner, command(bump, randomUUID(), null, "2025-" + month + "-05", versioned))));
    assert.equal(result.row.count, 5);
    assert.equal(result.row.status, status);
  }
  sql(`select journal.activate('${owner}',true)`);
  assert.throws(() => sql(`select journal.activate('${owner}',false)`), /misrepresent/);
  assert.throws(() => sql(`begin; delete from counter_logs; select journal.activate('${owner}',true); rollback`), /unreconciled/);
  const multi = habit.slice(0, -1) + "4";
  const measured = JSON.parse(sql(as(owner, command({ ...bump, counterId:"min" }, randomUUID(), null, "2024-01-01", multi))));
  assert.equal(measured.row.counts.min, 11);
  assert.equal(sql(`select value from counter_logs where log_id='${measured.row.id}'`), "11");
  assert.throws(() => sql(as(owner, "update profiles set time_zone='Invalid'")), /invalid profile/);
  assert.throws(() => sql(as(owner, "update habits set target_count=0")), /habits_target_count_check/);
  const countBeforeReset = sql("select count(*) from habit_logs");
  sql(as(owner, "select reset_current_streaks(); select reset_current_streaks()"));
  assert.equal(sql("select count(*) from habit_logs"), countBeforeReset);
  assert.equal(sql("select count(*) from streak_resets"), "11");
  const other = "40000000-1111-4111-8111-000000000001";
  sql(as(third, command({ kind:"mark",status:"done" }, randomUUID(), null, "2025-01-10", other)));
  sql(`select journal.activate('${third}',false)`);
  assert.equal(sql(as(third, "select status from habit_logs")), "done");
  sql(as(third, "update habit_logs set status='missed'"));
  sql(`select journal.activate('${third}',true)`);
  assert.equal(sql(as(third, "select status from habit_logs")), "missed");
  sql(as(third, `update habits set type='avoid',tracking_mode='count',target_count=0 where id='${other}'`));
  const now = sql(`select journal.day_for('${third}')`);
  const zero = command({kind:"increment",delta:-1},randomUUID(),null,now,other);
  assert.equal(JSON.parse(sql(as(third, zero))).row.status, "done");
  assert.equal(JSON.parse(sql(as(third, command(bump,randomUUID(),null,now,other)))).row.status, "missed");
  sql(as(owner, `update habits set increment_by=3 where id='${habit}'`));
  const amount = JSON.parse(sql(as(owner,command(bump,randomUUID(),null,"2025-08-02"))));
  assert.equal(amount.row.count,3);
  const absolute = command({kind:"set",value:8},randomUUID(),amount.row.revision,"2025-08-02");
  assert.equal(JSON.parse(sql(as(owner,absolute))).row.count,8);
  assert.equal(JSON.parse(sql(as(owner,command({kind:"set",value:3},randomUUID(),amount.row.revision,"2025-08-02")))).error,"conflict");
  const routine = (id, steps, disable=false) =>
    `select save_routine(${id ? "'"+id+"'" : "null"},'Routine','08:30','${JSON.stringify(steps)}',${disable})`;
  const rid = sql(as(owner, routine(null, [{id:habit},{name:"Walk"}])));
  const walk = sql(`select habit_id from chain_habits where chain_id='${rid}' and position=2`);
  sql(as(owner,routine(rid,[{id:walk},{id:habit}])));
  assert.throws(() => sql(as(owner,routine(rid,[{name:"Rollback"},{id:other}]))), /invalid step/);
  assert.equal(sql("select count(*) from habits where name='Rollback'"), "0");
  assert.equal(sql(`select habit_id from chain_habits where chain_id='${rid}' and position=1`), walk);
  assert.throws(() => sql(as(third,routine(rid,[],true))), /unknown routine/);
  sql(as(owner,`update habits set archived=true where id='${habit}';update habits set archived=false where id='${habit}'`));
  assert.equal(sql("select count(*) from habit_logs"), String(Number(countBeforeReset)+3));
  const plan = JSON.stringify({goal:{from:"2025-01-01",unit:"week",target:3,increase:1,limit:5},from:"2025-06-02",to:"2025-06-08"});
  const configure = "select configure_activity('"+habit+"',false,'"+plan+"')";
  sql(as(owner,configure));
  sql(as(owner,configure));
  assert.throws(()=>sql(as(third,configure)),/unknown habit|inactive/);
  sql(as(owner,"select configure_activity('"+rid+"',true,'"+plan+"')"));
  const finish = "select finish_session('"+randomUUID()+"','"+habit+"','2025-08-02',30000)";
  sql(as(owner,finish));
  sql(as(owner,finish));
  assert.throws(()=>sql(as(third,finish)),/invalid session/);
  assert.equal(sql(as(owner,"select journal_model()->'plans'->0->'goals'->0->>'unit'")),"week");
  assert.equal(sql(as(owner,"select count(*) from guided_sessions")),"1");
  assert.equal(sql(as(third,"select count(*) from guided_sessions")),"0");
  const device=randomUUID();
  const subscription={endpoint:"https://fcm.googleapis.com/test",keys:{auth:"fixture",p256dh:"fixture"}};
  const edge = endpoint => sql(as(owner, "select set_push_device('" + device + "','" +
    JSON.stringify({...subscription, endpoint}) + "')"));
  assert.equal(edge("https://wns2-bn3p.notify.windows.com/test"),"t");
  assert.equal(edge("https://wns2-bn3p.notify.windows.com.invalid/test"),"f");
  assert.equal(edge("https://wns2-bn3p.notify.windows.com@invalid.test/test"),"f");
  assert.equal(edge("http://wns2-bn3p.notify.windows.com/test"),"f");
  assert.equal(edge(subscription.endpoint),"t");
  const reminder={time:"00:00",days:[1,2,3,4,5,6,7],zone:"UTC",quietStart:"00:00",quietEnd:"00:00"};
  sql(as(owner,`select configure_activity('${walk}',false,'${JSON.stringify({reminder})}');select set_push_device('${device}','${JSON.stringify(subscription)}')`));
  assert.throws(()=>sql(as(owner,"select * from claim_due_push()")),/permission denied/);
  assert.equal(sql(as(third,`select defer_push('${device}','${walk}',false)`)),"f");
  const claim="set role service_role;select count(*) from claim_due_push()";
  const ticket=sql("insert into journal.dispatch_tickets default values returning ticket");
  const consume="set role anon; select count(*) from public.consume_dispatch('"+ticket+"')";
  assert.throws(()=>sql("set role anon;select * from journal.dispatch_tickets"),/permission denied/);
  assert.equal(sql(consume),"1");
  assert.throws(()=>sql(consume),/expired dispatch/);
  assert.equal(sql(claim),"0");
  sql(as(owner,`select defer_push('${device}','${walk}',false)`));
  assert.equal(sql(claim),"0");
  sql("update journal.push_delivery set resume_at=now()-interval '1 minute'");
  sql(as(owner,`update habits set archived=true where id='${walk}'`));
  assert.equal(sql(claim),"0");
  sql(as(owner,`update habits set archived=false where id='${walk}'`));
  const localDate=sql(`select journal.day_for('${owner}')`);
  sql(as(owner,command({kind:"mark",status:"done"},randomUUID(),null,localDate,walk)));
  assert.equal(sql(claim),"0");
  sql(as(owner,`select configure_activity('${walk}',false,'${JSON.stringify({from:localDate,to:localDate,reminder})}')`));
  assert.equal(sql(claim),"0");
  sql(as(owner,`select set_push_device('${device}',null)`));
  console.log("R24 · device isolation, deduplication, snooze and archive verified");
  console.log("R22/R23 · plan, pause, session replay and owner isolation verified");
  sql(as(owner,routine(rid,[],true)));
  assert.equal(sql(`select valid_until is not null from chains where id='${rid}'`), "t");
  console.log("R17/R18 · reorder, atomic rollback, ownership, archive and restore verified");
  backupAndVerify("after_upgrade");
  assert.equal(sql("select count(*) from log_operations","after_upgrade"), sql("select count(*) from log_operations"));
  sql(as(third, "select delete_my_account()"));
  assert.equal(sql(`select count(*) from habit_versions where user_id='${third}'`), "0");
  console.log("R16 · January/February goals, safe rollback and post-migration restore verified");
} catch (error) {
  if (!started && existsSync(join(dir, "log"))) console.error(readFileSync(join(dir, "log"), "utf8"));
  throw error;
} finally {
  if (started) run("pg_ctl", "-D", cluster, "-m", "fast", "-w", "stop");
  rmSync(dir, { recursive: true, force: true });
}
