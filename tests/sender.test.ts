import {afterEach,expect,it,vi} from "vitest";

const {rpc,send}=vi.hoisted(()=>({rpc:vi.fn(),send:vi.fn()}));
vi.mock("@supabase/supabase-js",()=>({createClient:()=>({rpc})}));
vi.mock("web-push",()=>({default:{setVapidDetails:vi.fn(),sendNotification:send}}));

afterEach(()=>{vi.unstubAllEnvs();vi.restoreAllMocks();vi.resetModules();});

it("R24 · el programador envía únicamente las entregas reservadas y omite datos del hábito",async()=>{
  for(const key of ["NEXT_PUBLIC_SUPABASE_URL","SUPABASE_SERVICE_ROLE_KEY","NEXT_PUBLIC_VAPID_KEY","VAPID_PRIVATE_KEY","VAPID_SUBJECT"]) vi.stubEnv(key,"fixture");
  vi.spyOn(console,"log").mockImplementation(()=>{});
  const subscription={endpoint:"https://fcm.googleapis.com/example",keys:{}};
  rpc.mockResolvedValueOnce({data:[{subscription,tag:"test:day"}]}).mockResolvedValueOnce({data:[]});
  await import("../scripts/send-reminders.mjs");
  vi.resetModules();
  await import("../scripts/send-reminders.mjs");
  expect(rpc).toHaveBeenCalledWith("claim_due_push");
  expect(send).toHaveBeenCalledTimes(1);
  expect(send).toHaveBeenCalledWith(subscription,JSON.stringify({tag:"test:day"}),expect.objectContaining({TTL:60}));
});
