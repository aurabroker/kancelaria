// Bez danych klienta: do bramki SMS trafia wyłącznie ten stały tekst.
// Bez polskich znaków (jeden tani SMS) i bez adresu strony (SMSAPI, błąd 94).
export const SMS_TEXT =
  "Nowe zgloszenie z formularza na stronie kancelarii. Szczegoly w mailu.";

export const warsawDay = (date = new Date()) =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Warsaw" }).format(date);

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
