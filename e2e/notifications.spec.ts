import { expect, test } from "@playwright/test";
import { isolated } from "./environment.mjs";

test.use({ serviceWorkers: "allow" });

test("R24 · sin pestañas abiertas, el aviso protege el contenido y dirige a Hoy", async ({
  context,
  page,
}) => {
  await page.goto("/login");
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  const worker = context.serviceWorkers().find((w) => w.url() === isolated.NEXT_PUBLIC_SITE_URL + "/sw.js");
  if (!worker) throw new Error("No se activó el servicio de Habits");
  await page.close();
  expect(context.pages()).toHaveLength(0);

  // Exercise the installed worker. Replace only OS display and window opening in this disposable context.
  const result = await worker.evaluate(async () => {
    const scope = self as unknown as {
      registration: ServiceWorkerRegistration;
      clients: { openWindow: (url: string) => Promise<void> };
    };
    const notices: { title: string; options?: NotificationOptions }[] = [];
    const opened: string[] = [];
    let closed = 0;
    scope.registration.showNotification = async (title, options) => {
      notices.push({ title, options });
    };
    scope.clients.openWindow = async (url) => {
      opened.push(url);
    };
    async function dispatch(type: string, fields: object) {
      const pending: Promise<unknown>[] = [];
      self.dispatchEvent(
        Object.assign(new Event(type), fields, {
          waitUntil: (promise: Promise<unknown>) => pending.push(promise),
        }),
      );
      await Promise.all(pending);
    }
    const click = (data: unknown) =>
      dispatch("notificationclick", {
        notification: { data, close: () => closed++ },
      });
    await dispatch("push", { data: null });
    await click({ habits: false });
    const unrelated = [notices.length, opened.length, closed];
    await dispatch("push", { data: { json: () => ({ tag: "test-24", name: "private" }) } });
    await click(notices[0]?.options?.data);
    return { unrelated, notices, opened, closed };
  });
  expect(result).toEqual({
    unrelated: [0, 0, 0],
    notices: [
      {
        title: "Habits",
        options: {
          body: "Tienes un hábito pendiente · A habit is waiting",
          tag: "habits:test-24",
          data: { habits: true },
        },
      },
    ],
    opened: ["/hoy"],
    closed: 1,
  });
});
