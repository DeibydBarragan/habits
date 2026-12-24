import { createServer } from "node:http";
import { isolated } from "./environment.mjs";

// Local HTTP double for Auth and PostgREST, shared by Next.js and the browser.
// Never send requests outside loopback or read project credentials.
const id = "10000000-1111-4111-8111-111111111111";
const user = { id, email: "test@example.com", app_metadata: { providers: ["email"] }, user_metadata: {}, aud: "authenticated" };
const session = { access_token: "local-token", token_type: "bearer", expires_in: 3600, refresh_token: "local-refresh", user };
let failRead = false;
let failWrite = false;
let link;
let passwordChanged = false;
let failLogout = false;
let populated = false;
let archived = false;
let trashed = null;
let versioned = false;
let routine;
let created = [];
let plans=[], sessions=[],pauses=[];
let entry = null;
const receipts=new Map();
let otherAccount=false;
let operation = null;
let denyGoogle = false;
let renewSession = false;
let refreshes = 0;
const habit = {
  id: "20000000-1111-4111-8111-111111111111", user_id: id, name: "Leer", type: "build",
  color: "#2563EB", category_id: null, next_habit_id: null, tracking_mode: "check",
  counters: [], unit: null, target_count: null, archived: false, days_active: [1,2,3,4,5,6,7],
  created_at: "2025-01-01T12:00:00Z",
};

let prefs={},notes=[],lastSteps=[];
let sample=[], history=[], stats={};
createServer(async (req, res) => {
  const { pathname, searchParams } = new URL(req.url, isolated.NEXT_PUBLIC_SUPABASE_URL);
  let raw = "";
  for await (const chunk of req) raw += chunk;
  const body = raw ? JSON.parse(raw) : {};
  function send(value, status = 200) {
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify(value));
  }
  if(pathname==="/metrics"){
    if(req.method==="POST")stats={requests:0,pages:0,rows:0};
    return send(stats);
  }
  if(sample.length && pathname.startsWith("/rest/"))stats.requests++;
  if (pathname === "/") return send({ time:plans[0]?.reminder?.time,lastSteps,link, passwordChanged, refreshes, sessions,operations:receipts.size,count:entry?.count });
  if (pathname === "/scenario") {
    prefs={};notes=[];lastSteps=[];
    sample=Array.from({length:body.size??0},(_,i)=>i?{...habit,id:crypto.randomUUID(),name:"Demo "+i}:habit);
    history=Array.from({length:body.days??0},(_,i)=>{
      const date=new Date(Date.now()-(i+1)*86400000).toLocaleDateString("en-CA",{timeZone:"America/Bogota"});
      return sample.map(h=>({id:crypto.randomUUID(),user_id:id,habit_id:h.id,date,status:"done",count:null,counts:{},revision:crypto.randomUUID()}));
    }).reverse().flat();
    failRead = !!body.failRead;
    failWrite = !!body.failWrite;
    failLogout = !!body.failLogout;
    populated = !!body.populated;
    plans=[];sessions=[];pauses=[];
    if(body.adaptive){
      prefs={suggest:true};
      plans=[{habit_id:habit.id,goals:[],instructions:"",rest_seconds:0,reminder:{
        time:"10:00",days:habit.days_active,zone:"America/Bogota",quietStart:"22:00",quietEnd:"06:00"
      }}];
    }
    archived = false;
    trashed = null;
    versioned = !!body.versioned;
    routine = null;
    created = [];
    otherAccount=false;entry = operation = null;receipts.clear();
    if(body.old) entry={id:crypto.randomUUID(),user_id:id,habit_id:habit.id,revision:crypto.randomUUID(),
      date:body.old,count:2,status:"missed",counts:{__habits_partial_v1:1}};
    denyGoogle = !!body.denyGoogle;
    renewSession = !!body.renewSession;
    refreshes = 0;
    link = null;
    passwordChanged = false;
    return send({});
  }
  if (pathname === "/auth/v1/authorize") {
    const target = new URL(searchParams.get("redirect_to"));
    if (target.origin !== isolated.NEXT_PUBLIC_SITE_URL) return send({}, 400);
    if (denyGoogle) target.searchParams.set("error", "access_denied");
    else target.searchParams.set("code", "valid");
    res.writeHead(302, { location: target.href });
    return res.end();
  }
  if(pathname==="/identity"){otherAccount=!!body.other;return send({});}
  if (pathname === "/auth/v1/user") {
    if (req.method === "PUT") passwordChanged = !!body.password;
    return send(otherAccount?{...user,id:"30000000-1111-4111-8111-111111111111"}:user);
  }
  if (pathname === "/auth/v1/logout") return failLogout ? send({ message: "Unavailable" }, 422) : send({}, 204);
  if (pathname === "/auth/v1/token") {
    if (searchParams.get("grant_type") === "pkce" && (!body.code_verifier || body.auth_code !== "valid")) {
      return send({ message: "Expired" }, 400);
    }
    if (searchParams.get("grant_type") === "refresh_token") {
      refreshes++;
      return send(session);
    }
    return send(renewSession ? { ...session, expires_in: 5 } : session);
  }
  if (["/auth/v1/signup", "/auth/v1/resend", "/auth/v1/recover"].includes(pathname)) {
    link = searchParams.get("redirect_to");
    if (pathname.endsWith("/signup")) return send(body.email === "pending@example.com" ? user : session);
    return send({});
  }
  if (pathname.startsWith("/rest/v1/")) {
    if (req.headers.authorization !== "Bearer local-token") return send({}, 401);
    if (pathname.endsWith("/rpc/journal_enabled")) return send(versioned);
    if (pathname.endsWith("/rpc/journal_summary")) return send({});
    if(pathname.endsWith("/rpc/configure_activity")){
      if(!versioned||body.p_id!==habit.id)return send(false);
      const p=body.p_data;
      plans=[{habit_id:habit.id,goals:p.goal?[p.goal]:[],instructions:p.instructions,rest_seconds:p.rest,reminder:p.reminder}];
      if(p.from)pauses=[{habit_id:habit.id,starts_on:p.from,ends_on:p.to}];
      return send(true);
    }
    if(pathname.endsWith("/rpc/finish_session")){
      sessions.push({habit_id:body.p_habit,day:body.p_day,elapsed_ms:body.p_ms});
      return send(true);
    }
    if (pathname.endsWith("/rpc/save_routine")) {
      const cid = crypto.randomUUID();
      lastSteps=body.p_steps;
      created = body.p_steps.map(step=>step.id===habit.id?habit:{...habit,id:crypto.randomUUID(),name:step.name});
      routine = { id:cid, name:body.p_name, source_head:null, chain_time:body.p_time,
        valid_from:"2025-01-01",valid_until:null,estimated:false };
      return send(cid);
    }
    if(sample.length){
      if(pathname.endsWith("/habits")){
        res.setHeader("Content-Range","0-"+(sample.length-1)+"/"+sample.length);
        return send(sample);
      }
      if(pathname.endsWith("/rpc/journal_model"))return send({
        zone:"America/Bogota",steps:[],chains:[],plans:[],sessions:[],pauses:[],resets:[],
        versions:sample.map((h,i)=>({...h,habit_id:h.id,valid_from:"2025-01-01",estimated:true,...(i?{}:{tracking_mode:"count",target_count:5})}))
      });
      if(pathname.endsWith("/habit_logs")){
        const bounds=searchParams.getAll("date");
        const rows=(entry?[...history,entry]:history).filter(r=>bounds.every(f=>f.startsWith("gte.")?r.date>=f.slice(4):r.date<=f.slice(4)));
        const start=Number(searchParams.get("offset"));
        const part=rows.slice(start,start+Number(searchParams.get("limit")??500));
        stats.pages++;stats.rows+=part.length;
        res.setHeader("Content-Range",part.length?start+"-"+(start+part.length-1)+"/"+rows.length:"*/0");
        return send(part);
      }
    }
    if (routine && pathname.endsWith("/habits")) {
      res.setHeader("Content-Range","0-"+(created.length-1)+"/"+created.length);
      return send(created);
    }
    if (routine && pathname.endsWith("/rpc/journal_model")) return send({
      zone:"America/Bogota",chains:[routine],pauses:[],resets:[],
      steps:created.map((h,i)=>({chain_id:routine.id,habit_id:h.id,position:i+1,valid_from:routine.valid_from,valid_until:null})),
      versions:created.map(h=>({...h,habit_id:h.id,valid_from:routine.valid_from,estimated:false})),
    });
    if (routine && pathname.endsWith("/rpc/apply_log_command")) {
      entry={id:crypto.randomUUID(), user_id:id,habit_id:body.p_habit,revision:crypto.randomUUID(),date:body.p_day,
        count:null,counts:{},status:"done"};
      return send({row:entry,previous:null});
    }
    if (pathname.endsWith("/rpc/journal_model")) return send(versioned ? {
      zone: "America/Bogota", steps: [], chains: [], plans, sessions, pauses, resets: [],
      versions: [{ ...habit, habit_id: habit.id, valid_from: "2025-01-01", estimated: true,
        tracking_mode: "count", target_count: 5 }],
    } : null);
    if (pathname.endsWith("/rpc/apply_log_command")) {
      if (!versioned || !body.p_operation || body.p_habit !== habit.id) return send({}, 403);
      if(receipts.has(body.p_operation))return send(receipts.get(body.p_operation));
      if(body.p_command.kind!=="increment" && (entry?.revision??null)!==body.p_expected)return send({error:"conflict"});
      const previous = entry;
      if (body.p_command.kind==="mark"){
        entry={id:crypto.randomUUID(),user_id:id,habit_id:habit.id,revision:crypto.randomUUID(),date:body.p_day,count:null,counts:{},status:body.p_command.status};
      }else if (body.p_command.kind === "set" && entry?.revision===body.p_expected && entry.date===body.p_day) {
        entry={...entry,revision:crypto.randomUUID(),count:body.p_command.value,status:body.p_command.value>=5?"done":"missed",counts:{}};
        operation=body.p_operation;
      } else if (body.p_command.kind === "increment") {
        entry = { id: crypto.randomUUID(), user_id: id, habit_id: habit.id, revision: crypto.randomUUID(),
          date: body.p_day, count:(previous?.count??0)+1, status:(previous?.count??0)>=4?"done":"missed",counts:(previous?.count??0)>=4?{}:{__habits_partial_v1:1} };
        operation = body.p_operation;
      } else if (body.p_command.kind === "undo" && body.p_command.undoOf === operation &&
        body.p_expected === entry?.revision) entry = null;
      else return send({error:"conflict"});
      receipts.set(body.p_operation,{row:entry,previous});
      return send({ row: entry, previous });
    }
    if (versioned && pathname.endsWith("/habits") && req.method === "PATCH" && !failWrite) {
      if (searchParams.get("id") !== "eq."+habit.id || searchParams.get("user_id") !== "eq."+id) return send({},403);
      if ("archived" in body) archived = body.archived;
      if ("trashed_at" in body) trashed = body.trashed_at;
      return send({id:habit.id});
    }
    if(pathname.endsWith("/profiles")&&searchParams.get("select")==="preferences")return send({preferences:prefs});
    if(pathname.endsWith("/habit_logs")&&searchParams.get("select")==="date,updated_at"){
      return send(Array.from({length:8},(_,i)=>{
        const date=new Date(Date.now()-(i+1)*86400000).toLocaleDateString("en-CA",{timeZone:"America/Bogota"});
        return {date,updated_at:date+"T13:25:00Z"};
      }));
    }
    if(pathname.endsWith("/rpc/save_personal_preferences")){prefs={...prefs,...body.p_settings};return send(true);}
    if(pathname.endsWith("/daily_notes")){
      const day=body.day??searchParams.get("day")?.slice(3);
      const row=notes.find(n=>n.day===day);
      if(req.method==="GET"){
        const found=day?(row?[row]:[]):notes;
        res.setHeader("Content-Range",found.length?"0-"+(found.length-1)+"/"+found.length:"*/0");
        return send(found);
      }
      if(req.method==="POST"&&row)return send({},409);
      if(req.method!=="POST"&&searchParams.get("revision")!=="eq."+row?.revision)return send({},406);
      notes=notes.filter(n=>n.day!==day);
      if(req.method==="DELETE")return send(row);
      const next={day,body:body.body,revision:crypto.randomUUID()};
      notes.push(next);return send(next);
    }
    if (req.method !== "GET") return failWrite ? send({ message: "Denied" }, 403) : send({ id });
    if (pathname.endsWith("/profiles")) return send([{ name: "Demo",preferences:prefs }]);
    if (pathname.endsWith("/habits") && failRead) return send({ message: "Unavailable" }, 403);
    if (pathname.endsWith("/habits")) res.setHeader("Content-Range", populated ? "0-0/1" : "*/0");
    if (pathname.endsWith("/habit_categories")) res.setHeader("Content-Range","*/0");
    if (pathname.endsWith("/habit_logs")) {
      const match=entry && searchParams.getAll("date").every(filter=>filter.startsWith("gte.")?
        entry.date>=filter.slice(4):entry.date<=filter.slice(4));
      res.setHeader("Content-Range", match ? "0-0/1" : "*/0");
      return send(match ? [entry] : []);
    }
    return send(pathname.endsWith("/habits") && populated ? [{...habit,archived,trashed_at:trashed}] : []);
  }
  send({}, 404);
}).listen(Number(new URL(isolated.NEXT_PUBLIC_SUPABASE_URL).port), "127.0.0.1");
