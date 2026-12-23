import { createClient } from "@supabase/supabase-js";
import { z } from "zod";
import { deliver } from "@/lib/deliver.mjs";

export async function POST(request: Request) {
  const ticket = z.uuid().safeParse(request.headers.get("x-dispatch"));
  if (!ticket.success) return new Response(null, {status: 403});
  if (!process.env.VAPID_PRIVATE_KEY || !process.env.NEXT_PUBLIC_VAPID_KEY || !process.env.VAPID_SUBJECT)
    return new Response(null, {status: 503});
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error} = await db.rpc("consume_dispatch",{p_ticket:ticket.data});
  if(error) return new Response(null,{status:error.code==="42501"?403:503});
  const failed = await deliver(data);
  return Response.json({claimed:data.length,failed},{status:failed?502:200});
}
