import { test } from "node:test";
import assert from "node:assert/strict";
import { notify, SMS_TEXT, warsawDay } from "../src/notify.js";

function setup({ allowed = true, sms = { count: 1, list: [] }, env = {} } = {}) {
  const calls = [];
  const limits = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    if (sms instanceof Error) throw sms;
    return Response.json(sms);
  };
  return {
    calls,
    limits,
    deps: { fetchFn, take: async (day, max) => { limits.push([day, max]); return allowed; }, log: () => {} },
    env: { DAILY_LIMIT: "20", SMSAPI_TOKEN: "tok", SMS_TO: "48000000000", SMS_FROM: "AuraExpert", ...env },
  };
}

test("wysyła SMS o stałej treści na numer z sekretu", async () => {
  const s = setup();
  assert.equal(await notify(s.env, s.deps), "sms_wyslany");
  const [c] = s.calls;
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

test("po przekroczeniu dziennego limitu SMS nie wychodzi", async () => {
  const s = setup({ allowed: false });
  assert.equal(await notify(s.env, s.deps), "limit_dzienny");
  assert.equal(s.limits[0][1], 20);
  assert.equal(s.calls.length, 0);
});

test("błąd bramki (także z HTTP 200) i brak sieci to wynik, a nie wyjątek", async () => {
  for (const sms of [{ error: 103, message: "brak środków" }, new Error("sieć")]) {
    const s = setup({ sms });
    assert.equal(await notify(s.env, s.deps), "blad");
  }
});

test("bez sekretów nic nie wysyła i nie zużywa limitu", async () => {
  for (const env of [{ SMSAPI_TOKEN: undefined }, { SMS_TO: undefined }]) {
    const s = setup({ env });
    assert.equal(await notify(s.env, s.deps), "brak_konfiguracji");
    assert.equal(s.calls.length + s.limits.length, 0);
  }
});

test("dzień liczony jest według czasu warszawskiego", () => {
  assert.equal(warsawDay(new Date("2026-07-01T22:30:00Z")), "2026-07-02");
});
