import { test } from "node:test";
import assert from "node:assert/strict";
import { handle, notify, SMS_TEXT, warsawDay } from "../src/handler.js";

const ORIGIN = "https://idzik.org.pl";

function setup({ human = true, allowed = true, sms = { count: 1, list: [] }, env = {} } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url: String(url), init });
    if (String(url).includes("siteverify")) return Response.json({ success: human });
    if (sms instanceof Error) throw sms;
    return Response.json(sms);
  };
  const limits = [];
  return {
    calls,
    limits,
    deps: { fetchFn, take: async (day, max) => { limits.push([day, max]); return allowed; }, log: () => {} },
    env: {
      ALLOWED_ORIGINS: "https://idzik.org.pl,https://www.idzik.org.pl",
      DAILY_LIMIT: "20",
      TURNSTILE_SECRET: "ts",
      SMSAPI_TOKEN: "tok",
      SMS_TO: "48000000000",
      SMS_FROM: "AuraExpert",
      ...env,
    },
  };
}
const post = (body = "token=abc", origin = ORIGIN) =>
  new Request("https://w.example/", {
    method: "POST",
    headers: { Origin: origin, "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });
const smsCalls = (s) => s.calls.filter((c) => c.url.includes("smsapi"));

test("wysyła SMS o stałej treści na numer z sekretu", async () => {
  const s = setup();
  const res = await handle(post("token=abc&name=Jan&message=tajne"), s.env, s.deps);
  assert.equal(res.status, 204);
  assert.equal(res.headers.get("Access-Control-Allow-Origin"), ORIGIN);
  const [c] = smsCalls(s);
  assert.equal(c.url, "https://api.smsapi.pl/sms.do");
  assert.equal(c.init.headers.Authorization, "Bearer tok");
  assert.deepEqual(Object.fromEntries(c.init.body), {
    from: "AuraExpert", to: "48000000000", message: SMS_TEXT, format: "json", encoding: "utf-8",
  });
});

test("treść mieści się w jednym SMS-ie, bez polskich znaków i bez adresu strony", () => {
  assert.ok(SMS_TEXT.length <= 160);
  assert.match(SMS_TEXT, /^[\x20-\x7e]+$/);
  assert.doesNotMatch(SMS_TEXT, /\w\.\w|:\/\//);
});

test("odrzuca obcą stronę, brak tokenu, za duże body i złą metodę", async () => {
  for (const [req, status] of [
    [post("token=abc", "https://zla.example"), 403],
    [post(""), 400],
    [post("token=" + "a".repeat(5000)), 413],
    [new Request("https://w.example/", { headers: { Origin: ORIGIN } }), 405],
  ]) {
    const s = setup();
    assert.equal((await handle(req, s.env, s.deps)).status, status);
    assert.equal(s.calls.length, 0);
  }
});

test("bot nie wysyła SMS-a ani nie zużywa limitu", async () => {
  const s = setup({ human: false });
  assert.equal((await handle(post(), s.env, s.deps)).status, 403);
  assert.equal(smsCalls(s).length, 0);
  assert.equal(s.limits.length, 0);
});

test("po przekroczeniu dziennego limitu SMS nie wychodzi", async () => {
  const s = setup({ allowed: false });
  assert.equal((await handle(post(), s.env, s.deps)).status, 429);
  assert.equal(s.limits[0][1], 20);
  assert.equal(smsCalls(s).length, 0);
});

test("błąd bramki (także z HTTP 200) i brak sieci dają 502", async () => {
  for (const sms of [{ error: 103, message: "brak środków" }, new Error("sieć")]) {
    const s = setup({ sms });
    assert.equal((await handle(post(), s.env, s.deps)).status, 502);
  }
});

test("bez skonfigurowanych sekretów zwraca 503 i nic nie wysyła", async () => {
  const s = setup({ env: { SMSAPI_TOKEN: undefined } });
  assert.equal((await handle(post(), s.env, s.deps)).status, 503);
  assert.equal(s.calls.length, 0);
});

test("dzień liczony jest według czasu warszawskiego", () => {
  assert.equal(warsawDay(new Date("2026-07-01T22:30:00Z")), "2026-07-02");
});

test("notify (dla innych Workerów) wysyła SMS z tym samym limitem", async () => {
  const s = setup();
  assert.equal(await notify(s.env, s.deps), "sms_wyslany");
  assert.equal(smsCalls(s).length, 1);
  assert.equal(s.limits.length, 1);

  const pelny = setup({ allowed: false });
  assert.equal(await notify(pelny.env, pelny.deps), "limit_dzienny");
  assert.equal(smsCalls(pelny).length, 0);
});

test("notify zgłasza awarię wynikiem, a nie wyjątkiem", async () => {
  const s = setup({ sms: { error: 14, message: "zły nadawca" } });
  assert.equal(await notify(s.env, s.deps), "blad");
  const bez = setup({ env: { SMS_TO: undefined } });
  assert.equal(await notify(bez.env, bez.deps), "brak_konfiguracji");
  assert.equal(bez.calls.length, 0);
});
