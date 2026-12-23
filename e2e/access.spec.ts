import { test, expect, type Page, type APIRequestContext } from "@playwright/test";
import { isolated } from "./environment.mjs";

const api = isolated.NEXT_PUBLIC_SUPABASE_URL;
async function scenario(request: APIRequestContext, data = {}) {
  await request.post(api + "/scenario", { data });
}
test.beforeEach(async ({ request }) => scenario(request));

async function enter(page: Page, email = "test@example.com", route = "/login") {
  await page.goto(route);
  await page.locator('[name="email"]').fill(email);
  await page.locator('[name="password"]').fill("test-pass");
  await page.locator('[name="password"]').press("Enter");
}

async function followEmail(page: Page, request: APIRequestContext) {
  const { link } = await (await request.get(api)).json();
  const url = new URL(link);
  expect(url.href).toBe(isolated.NEXT_PUBLIC_SITE_URL + "/auth/callback");
  url.searchParams.set("code", "valid");
  await page.goto(url.href);
}

test("R10 · confirmación pendiente y reenvío", async ({ page, request }) => {
  await enter(page, "pending@example.com", "/registro");
  await expect(page.getByText(/Revisa tu correo y abre/)).toBeVisible();
  await page.getByRole("button", { name: "Reenviar confirmación" }).click();
  await expect(page.getByText(/nuevo enlace/)).toBeVisible();
  await followEmail(page, request);
  await expect(page.getByText("Nada para hoy")).toBeVisible();
});

test("R10 · registro directo, navegación y cierre de sesión", async ({ page, request }) => {
  await enter(page, "direct@example.com", "/registro");
  await expect(page.getByText("Nada para hoy")).toBeVisible();
  for (const name of ["Hábitos", "Informes", "Ajustes"]) {
    await page.getByRole("tab", { name }).click();
    await expect(page.getByRole("heading", { name, exact: true })).toBeVisible();
  }
  await scenario(request, { failLogout: true });
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "No se pudo confirmar" })).toBeVisible();
  await expect(page).toHaveURL(/error=logout/);
  await scenario(request);
  await enter(page);
  await page.getByRole("button", { name: "Salir" }).click();
  await expect(page).toHaveURL(/\/login$/);
  await page.goto("/hoy");
  await expect(page).toHaveURL(/\/login$/);
});

test("R10 · Google cancelado y reintento con sesión válida", async ({ page, request }) => {
  await scenario(request, { denyGoogle: true });
  await page.goto("/login");
  await page.getByRole("button", { name: "Continuar con Google" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Google" })).toBeVisible();
  await scenario(request);
  await page.getByRole("button", { name: "Continuar con Google" }).click();
  await expect(page.getByText("Nada para hoy")).toBeVisible();
});

test("R10 · enlace vencido y recuperación", async ({ page, request }) => {
  await page.goto("/login?mode=recovery");
  await page.locator('[name="email"]').fill("test@example.com");
  await page.getByRole("button", { name: /Enviar enlace/ }).click();
  await expect(page.getByText(/Si existe una cuenta/)).toBeVisible();
  await page.goto("/auth/callback?code=expired");
  await expect(page.getByRole("alert").filter({ hasText: "venció" })).toBeVisible();
  await page.locator('[name="email"]').fill("test@example.com");
  await page.getByRole("button", { name: /Enviar enlace/ }).click();
  await expect(page.getByText(/Si existe una cuenta/)).toBeVisible();
  await followEmail(page, request);
  await expect(page).toHaveURL(/\/auth\/reset$/);
  await page.locator('[name="password"]').fill("new-test-pass");
  await page.locator('[name="confirm"]').fill("new-test-pass");
  await page.getByRole("button", { name: "Guardar contraseña" }).click();
  await expect(page.getByText("Nada para hoy")).toBeVisible();
  expect((await (await request.get(api)).json()).passwordChanged).toBe(true);
});

test("R11 · lectura fallida y cuenta vacía", async ({ page, request }) => {
  await scenario(request, { failRead: true });
  await enter(page);
  await expect(page.getByRole("alert").filter({ hasText: "No se pudieron cargar" })).toBeVisible();
  await expect(page.getByText("Nada para hoy")).toHaveCount(0);
  await scenario(request);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByText("Nada para hoy")).toBeVisible();
});

test("R11 · edición y archivo fallidos conservan el hábito", async ({ page, request }) => {
  await scenario(request, { failWrite: true, populated: true });
  await enter(page);
  await expect(page).toHaveURL(/\/hoy$/);
  await page.goto("/habitos");
  await page.getByRole("button", { name: "Editar", exact: true }).click();
  await page.locator('input[name="name"]').fill("Lectura");
  await page.locator('input[name="name"]').press("Enter");
  await expect(page.getByText("No se pudo guardar.")).toBeVisible();
  await expect(page.locator('input[name="name"]')).toHaveValue("Lectura");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Archivar hábito Leer" }).click();
  await page.getByRole("button", { name: "Archivar hábito", exact: true }).click();
  await expect(page.getByRole("dialog").getByText("No se pudo guardar.")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByText("Leer", { exact: true })).toBeVisible();
});

test("R11 · una actualización fallida conserva la vista de la cuenta", async ({ page, request }) => {
  await scenario(request, { populated: true });
  await enter(page);
  await expect(page).toHaveURL(/\/hoy$/);
  await page.goto("/habitos");
  await scenario(request, { populated: true, failRead: true });
  await page.getByRole("button", { name: "Archivar hábito Leer" }).click();
  await page.getByRole("button", { name: "Archivar hábito", exact: true }).click();
  await expect(page.getByText(/No se pudieron cargar/)).toBeVisible();
  await expect(page.getByText("Leer", { exact: true }).first()).toBeVisible();
  await scenario(request);
  await page.getByRole("button", { name: "Reintentar" }).click();
  await expect(page.getByText("Sin hábitos por aquí")).toBeVisible();
});

test("R10 · móvil en inglés, tema oscuro y teclado", async ({ page, context }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.emulateMedia({ colorScheme: "dark" });
  await context.addCookies([{ name: "habits-lang", value: "en", url: isolated.NEXT_PUBLIC_SITE_URL }]);
  await page.goto("/login");
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("link", { name: "Forgot your password?" }).press("Enter");
  await expect(page.getByRole("button", { name: "Send recovery link" })).toBeVisible();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBeLessThanOrEqual(360);
});

test("R10 · la sesión renovada persiste en la siguiente visita", async ({ page, request }) => {
  await scenario(request, { renewSession: true });
  await enter(page);
  await expect(page.getByText("Nada para hoy")).toBeVisible();
  expect((await (await request.get(api)).json()).refreshes).toBe(1);
  await page.reload();
  await expect(page.getByText("Nada para hoy")).toBeVisible();
  expect((await (await request.get(api)).json()).refreshes).toBe(1);
});

test("R12 · la cuenta activada usa la versión vigente y deshace por revisión", async ({ page, request }) => {
  await scenario(request, { populated: true, versioned: true });
  await enter(page);
  const add = page.getByRole("button", { name: "+1", exact: true });
  await expect(add).toBeVisible();
  await add.click();
  await expect(page.getByText("1 / 5", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: /Deshacer/ }).click();
  await expect(page.getByText("1 / 5", { exact: false })).toHaveCount(0);
  await expect(add).toBeEnabled();
  await page.reload();
  await expect(page.getByText("– / 5", { exact: false })).toBeVisible();
});

test("R17 · reordena con teclado y retoma en una segunda sesión móvil", async ({ page, browser, request }) => {
  await scenario(request, {versioned:true});
  await enter(page);
  await expect(page).toHaveURL(/\/hoy$/);
  await page.goto("/habitos");
  await page.getByRole("button",{name:"Nueva rutina"}).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByLabel("Nombre de la rutina").fill("Antes de salir");
  for (const name of ["Leer","Caminar"]) {
    await dialog.getByRole("textbox").last().fill(name);
    await dialog.getByRole("button",{name:"Añadir",exact:true}).click();
  }
  await dialog.getByRole("button",{name:"Subir Caminar"}).press("Enter");
  await expect(dialog.getByText("Caminar → Leer")).toBeVisible();
  await page.screenshot({path:"test-results/editor.png"});
  await page.setViewportSize({width:360,height:780});
  await page.screenshot({path:"test-results/editor-mobile.png"});
  expect(await dialog.locator("fieldset").evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.setViewportSize({width:1280,height:720});
  await dialog.getByRole("button",{name:"Guardar rutina"}).click();
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button",{name:/Cadenas de hábitos/}).click();
  await page.getByRole("button",{name:"Cualquier momento",exact:true}).click();
  await expect(page.getByText("Antes de salir",{exact:true})).toBeVisible();
  await page.goto("/hoy");
  await page.getByRole("button",{name:"Empezar cadena"}).waitFor();
  await expect.poll(()=>page.locator("main header").last().evaluate(el=>{for(let n:Element|null=el;n;n=n.parentElement)if(Number(getComputedStyle(n).opacity)<.99)return false;return true;})).toBe(true);
  await page.screenshot({path:"test-results/hoy.png"});
  await page.getByRole("button",{name:"Empezar cadena"}).click();
  await expect(dialog.getByText("Caminar",{exact:true})).toBeVisible();
  await dialog.getByRole("button",{name:"Hecho",exact:true}).click();
  await expect(dialog.getByText("Leer",{exact:true})).toBeVisible();
  await page.keyboard.press("Escape");
  const mobile=await browser.newPage({viewport:{width:360,height:780},timezoneId:"America/Bogota",baseURL:isolated.NEXT_PUBLIC_SITE_URL});
  try {
    await enter(mobile);
    await mobile.getByRole("button",{name:"Continuar cadena"}).click();
    await expect(mobile.getByRole("dialog").getByText("Leer",{exact:true})).toBeVisible();
    await mobile.screenshot({path:"test-results/paso.png"});
    expect(await mobile.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
    await mobile.getByRole("dialog").getByRole("button",{name:"Hecho",exact:true}).press("Enter");
    await expect(mobile.getByRole("dialog")).toHaveCount(0);
  } finally {await mobile.close();}
});

test("R18 · archivar, mover a papelera y restaurar conserva el avance en móvil", async ({page,request})=>{
  await page.setViewportSize({width:360,height:780});
  await scenario(request,{populated:true,versioned:true});
  await enter(page);
  await page.getByRole("button",{name:"+1",exact:true}).click();
  await expect(page.getByRole("button",{name:/Deshacer/})).toBeVisible();
  await page.goto("/habitos");
  await page.getByRole("button",{name:"Archivar hábito Leer"}).waitFor();
  await page.screenshot({path:"test-results/habitos.png"});
  await page.getByRole("button",{name:"Archivar hábito Leer"}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Archivar hábito"}).click();
  await page.locator("summary").filter({hasText:"Archivados"}).click();
  await page.getByRole("button",{name:"Mover a papelera"}).click();
  await page.locator("summary").filter({hasText:"Papelera"}).click();
  await page.getByRole("button",{name:"Restaurar"}).waitFor();
  await page.goto("/ajustes");
  const backup=page.waitForEvent("download");
  await page.getByRole("button",{name:/Descargar todo el historial/}).click();
  let data="";
  for await(const chunk of await (await backup).createReadStream()) data+=chunk.toString();
  expect(JSON.parse(data)).toMatchObject({habits:[{archived:true}],logs:[{count:1}]});
  await page.goto("/habitos");
  await page.locator("summary").filter({hasText:"Papelera"}).click();
  await page.getByRole("button",{name:"Restaurar"}).click();
  await expect(page.getByRole("button",{name:"Archivar hábito Leer"})).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.goto("/hoy");
  await expect(page.getByText("1 / 5",{exact:false})).toBeVisible();
});

test("R20 · corregir un contador antiguo actualiza racha, informe y descargas",async({page,request})=>{
  const old="2026-04-12";
  await scenario(request,{populated:true,versioned:true,old});
  await enter(page);
  await expect(page.getByRole("button",{name:"+1",exact:true})).toBeVisible();
  await page.goto("/informes?range=custom&from=2026-04-10&to="+old);
  const day=page.getByRole("group",{name:"Editar día"}).getByRole("button",{name:/12 abr/});
  await day.click();
  await expect(page.getByRole("spinbutton")).toHaveValue("2");
  await page.getByRole("spinbutton").fill("5");
  await page.getByRole("button",{name:"Guardar",exact:true}).click();
  await expect(day).toHaveAccessibleName(/Hecho/);
  await expect(page.getByTestId("comparison")).toContainText("33,3 pp");
  await expect(page.getByTestId("report-streak")).toHaveText("1");
  await expect(page.getByRole("button",{name:"JSON"})).toBeEnabled();
  await page.reload();
  await expect(day).toHaveAccessibleName(/Hecho/);
  await expect(page.getByTestId("report-streak")).toHaveText("1");
  for(const format of ["JSON","CSV"]){
    const download=page.waitForEvent("download");
    await page.getByRole("button",{name:format,exact:true}).click();
    const stream=await (await download).createReadStream();
    let file="";
    for await(const chunk of stream) file+=chunk.toString();
    if(format==="JSON"){
      const {rows}=JSON.parse(file);
      expect(rows).toHaveLength(3);
      expect(rows[2]).toMatchObject({date:old,value:5,day:"done",version:"2025-01-01"});
    }else{
      const rows=file.split("\r\n");
      expect(rows).toHaveLength(4);
      expect(rows[3]).toContain('"2026-04-12","done"');
      expect(rows[3].split(",")[rows[0].split(",").indexOf('"value"')]).toBe('"5"');
    }
  }
  await page.setViewportSize({width:360,height:800});
  await page.evaluate(()=>window.scrollTo({top:0,behavior:"instant"}));
  await page.screenshot({path:"test-results/informes.png",fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
});

test("R23 · recupera el temporizador en móvil y confirma a qué día asignar la sesión", async ({page,request})=>{
  await scenario(request,{populated:true,versioned:true});
  await page.setViewportSize({width:360,height:800});
  await page.clock.setFixedTime(new Date("2026-12-22T04:59:30Z"));
  await enter(page);
  await page.getByRole("button",{name:"Leer",exact:true}).first().click();
  await page.getByRole("button",{name:"Iniciar temporizador"}).click();
  await page.clock.setFixedTime(new Date("2026-12-22T05:00:30Z"));
  await page.reload();
  await expect(page.locator("output")).toHaveText("00:01:00");
  await page.getByRole("button",{name:"Pausar",exact:true}).click();
  await page.clock.setFixedTime(new Date("2026-12-22T05:01:30Z"));
  await page.getByRole("button",{name:"Reanudar",exact:true}).click();
  await page.clock.setFixedTime(new Date("2026-12-22T05:01:40Z"));
  await page.getByRole("button",{name:"Guardar duración"}).click();
  await page.getByRole("button",{name:"2026-12-21",exact:true}).click();
  await expect(page.locator("output")).toHaveCount(0);
  expect((await (await request.get(api)).json()).sessions).toMatchObject([{day:"2026-12-21",elapsed_ms:70000}]);
});
test("R22/R24 · programa una meta, rechaza avisos, pospone y completa",async({page,request})=>{
  await scenario(request,{populated:true,versioned:true});
  await page.setViewportSize({width:360,height:800});
  await page.addInitScript(()=>Object.defineProperty(window,"Notification",{value:{permission:"denied",requestPermission:async()=>"denied"}}));
  await enter(page);
  await expect(page.getByRole("button",{name:"+1",exact:true})).toBeVisible();
  await page.goto("/habitos");
  await page.getByRole("button",{name:"Programar Leer"}).click();
  const dialog=page.getByRole("dialog");
  await dialog.getByLabel("Frecuencia").selectOption("week");
  await dialog.getByLabel("Recordarme en Hoy").check();
  await dialog.locator('[name="time"]').fill("00:00");
  for(const k of ["quietStart","quietEnd"]) await dialog.locator('[name="'+k+'"]').fill("00:00");
  expect(await dialog.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await page.screenshot({path:"test-results/programar.png"});
  await dialog.getByRole("button",{name:"Guardar programación"}).click();
  await expect(dialog).toHaveCount(0);
  await page.goto("/hoy");
  await expect(page.getByText(/0\/3 · Semana/)).toBeVisible();
  await page.getByRole("button",{name:"Activar en este dispositivo"}).click();
  await expect(page.getByText("Solo avisos internos")).toBeVisible();
  await page.getByRole("button",{name:"Posponer 10 min"}).click();
  await page.getByRole("button",{name:"Leer",exact:true}).first().click();
  await page.getByRole("dialog").getByRole("button",{name:"Hecho",exact:true}).click();
  await expect(page.getByText(/1\/3 · Semana/)).toBeVisible();
  await page.clock.setFixedTime(new Date(Date.now()+660000));
  await page.reload();
  await expect(page.getByText(/1\/3 · Semana/)).toBeVisible();
  await expect(page.getByRole("button",{name:"Posponer 10 min"})).toHaveCount(0);
});
