// Bez danych klienta: do bramki SMS trafia wyłącznie ten stały tekst.
// Bez polskich znaków (jeden tani SMS) i bez adresu strony (SMSAPI, błąd 94).
export const SMS_TEXT =
  "Nowe zgloszenie z formularza na stronie kancelarii. Szczegoly w mailu.";

const MAX_BODY = 4096;

export const warsawDay = (date = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(date);

async function isHuman(token, env, fetchFn) {
  const res = await fetchFn("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
    method: "POST",
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token }),
    signal: AbortSignal.timeout(10_000),
  });
  return (await res.json()).success === true;
}

async function sendSms(env, fetchFn) {
  const res = await fetchFn("https://api.smsapi.pl/sms.do", {
    method: "POST",
    headers: { Authorization: `Bearer ${env.SMSAPI_TOKEN}` },
    body: new URLSearchParams({
      from: env.SMS_FROM,
      to: env.SMS_TO,
      message: SMS_TEXT,
      format: "json",
      encoding: "utf-8",
    }),
    signal: AbortSignal.timeout(10_000),
  });
  const data = await res.json();
  // SMSAPI zgłasza błędy w treści odpowiedzi, także przy HTTP 200.
  if (!res.ok || data.error) throw new Error(`SMSAPI ${res.status}, kod ${data.error}: ${data.message}`);
}

// Wysyła powiadomienie w ramach limitu. Nigdy nie rzuca: SMS jest dodatkiem do maila.
export async function notify(env, { fetchFn, take, log }) {
  let event, message;
  try {
    if (!env.SMSAPI_TOKEN || !env.SMS_TO) event = "brak_konfiguracji";
    else if (!(await take(warsawDay(), Number(env.DAILY_LIMIT)))) event = "limit_dzienny";
    else {
      await sendSms(env, fetchFn);
      event = "sms_wyslany";
    }
  } catch (error) {
    event = "blad";
    message = error.message;
  }
  log({ event, message });
  return event;
}

const STATUS = { sms_wyslany: 204, limit_dzienny: 429, brak_konfiguracji: 503, blad: 502 };

export async function handle(request, env, deps) {
  const { fetchFn, log } = deps;
  const origin = request.headers.get("Origin");
  if (!env.ALLOWED_ORIGINS.split(",").includes(origin)) return new Response(null, { status: 403 });
  const reply = (status) =>
    new Response(null, { status, headers: { "Access-Control-Allow-Origin": origin, Vary: "Origin" } });

  if (request.method !== "POST") return reply(405);
  if (!env.TURNSTILE_SECRET || !env.SMSAPI_TOKEN || !env.SMS_TO) {
    log({ event: "brak_konfiguracji" });
    return reply(503);
  }

  // Najpierw deklarowany rozmiar, potem rzeczywisty.
  const length = Number(request.headers.get("Content-Length") ?? NaN);
  if (length > MAX_BODY) return reply(413);
  const body = await request.text();
  if (body.length > MAX_BODY) return reply(413);
  const token = new URLSearchParams(body).get("token");
  if (!token) return reply(400);

  try {
    if (!(await isHuman(token, env, fetchFn))) return reply(403);
  } catch (error) {
    log({ event: "blad", message: error.message });
    return reply(502);
  }
  return reply(STATUS[await notify(env, deps)]);
}
