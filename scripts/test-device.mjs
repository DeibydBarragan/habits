// One local, explicitly requested Web Push. Never load production credentials or save subscriptions.
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import webpush from "web-push";
import { isPushEndpoint } from "../lib/push-endpoint.mjs";

const keys = webpush.generateVAPIDKeys();
webpush.setVapidDetails("https://habits-gamma-ten.vercel.app", keys.publicKey, keys.privateKey);
const tag = randomUUID();
const worker = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");
let origin;
const status = { provider: null, sent: null, received: null, opened: null, error: null };
const server = createServer(async (req, res) => {
  function reply(value, type = "text/plain", code = 200) {
    res.writeHead(code, {
      "Content-Type": type + "; charset=utf-8",
      "Cache-Control": "no-store",
      "Content-Security-Policy":
        "default-src 'self'; frame-ancestors 'none'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'",
    });
    res.end(value);
  }
  if ("http://" + req.headers.host !== origin) return reply("", undefined, 403);
  const path = req.url;
  if (req.method === "POST") {
    if (req.headers.origin !== origin || req.headers["x-test"] !== tag) return reply("", undefined, 403);
    if (path === "/received") {
      status.received = new Date();
      return reply("ok");
    }
    if (path !== "/send" || status.provider) return reply("Prueba ya solicitada.", undefined, 409);
    try {
      let body = "";
      for await (const part of req) {
        body += part;
        if (body.length > 4096) throw Error();
      }
      const sub = JSON.parse(body);
      if (!isPushEndpoint(sub.endpoint)) return reply("Proveedor no compatible.", undefined, 400);
      const url = new URL(sub.endpoint);
      if (status.provider) return reply("Prueba ya solicitada.", undefined, 409);
      status.provider = url.hostname;
      setTimeout(async () => {
        try {
          await webpush.sendNotification(sub, JSON.stringify({ tag }), { TTL: 60, timeout: 10000 });
          status.sent = new Date();
        } catch (err) {
          status.error = err.statusCode || "transport";
        }
      }, 20000);
      return reply(
        "Cerrá esta pestaña ahora. El aviso se enviará en 20 segundos. Al recibirlo, pulsalo para confirmar.",
      );
    } catch {
      return reply("Suscripción inválida.", undefined, 400);
    }
  }
  if (path === "/status") return reply(JSON.stringify(status), "application/json");
  if (path === "/offline.html" || path === "/agenda.js") return reply("");
  if (path === "/sw.js")
    return reply(
      worker +
        `
    self.addEventListener("push", e => {
      if(e.data?.json().tag === "${tag}") e.waitUntil(fetch("/received", {method:"POST",headers:{"X-Test":"${tag}"}}));
    });`,
      "application/javascript",
    );
  if (path !== "/" && path !== "/hoy") return reply("", undefined, 404);
  if (path === "/hoy" && status.received) status.opened = new Date();
  reply(
    `<!doctype html><html lang="es"><meta charset="utf-8"><title>Habits · Prueba de aviso</title>
  <style>body{margin:12vh auto;max-width:34em;padding:1em;font:18px/1.55 system-ui;color:#16352f}
  button{padding:.7em 1em;background:#086456;color:white;font:inherit;border:0;border-radius:.6em;cursor:pointer}
  button:disabled{opacity:.5}button[hidden]{display:none}</style>
  <h1>Habits · Prueba de aviso</h1>
  <p id="info">Una sola notificación de prueba en este equipo. La suscripción se usa en memoria y no se guarda en tu cuenta. Aceptá el permiso de Edge y cerrá esta pestaña cuando aparezca la indicación.</p>
  <button id="start" disabled>Permitir y enviar un aviso</button>
  <button id="stop" hidden>Retirar suscripción de prueba</button>
  <script>
  const info=document.querySelector("#info"), start=document.querySelector("#start"), stop=document.querySelector("#stop");
  async function init(){
    await navigator.serviceWorker.register("/sw.js");
    const reg=await navigator.serviceWorker.ready;
    if(await reg.pushManager.getSubscription()){
      start.hidden=true;stop.hidden=false;
      info.textContent=${JSON.stringify(status.opened ? "Se recibió el aviso y se abrió la ruta Hoy de prueba." : "Hay una suscripción local de prueba.")};
    }
    start.disabled=false;
    start.onclick=async()=>{
      start.disabled=true;
      try{
        if(await Notification.requestPermission()!=="granted")throw Error("Permiso no concedido.");
        const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:"${keys.publicKey}"});
        stop.hidden=false;
        const result=await fetch("/send",{method:"POST",headers:{"X-Test":"${tag}"},body:JSON.stringify(sub)});
        info.textContent=await result.text();
        stop.hidden=result.ok;
      }catch(e){info.textContent=e.message;}
    };
    stop.onclick=async()=>{
      const sub=await reg.pushManager.getSubscription();
      if(sub && !await sub.unsubscribe()) throw Error();
      await reg.unregister();
      stop.hidden=true;info.textContent="Suscripción retirada. Podés cerrar la pestaña.";
    };
  }
  init().catch(()=>info.textContent="No se pudo activar el servicio local.");
  </script></html>`,
    "text/html",
  );
});
server.listen(0, "127.0.0.1", () => {
  origin = "http://127.0.0.1:" + server.address().port;
  console.log(origin);
});
setTimeout(() => server.close(), 60 * 60 * 1000).unref();
