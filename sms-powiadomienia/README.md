# SMS po przyjściu formularza

Po udanym wysłaniu formularza z `index.html` (Web3Forms → mail) strona wywołuje
Worker `kancelaria-sms`, a ten wysyła SMS przez SMSAPI. Mail nie zależy od SMS-a.

Strony rozwodowe (repozytorium `kancelaria-worker`) wołają ten sam Worker wewnętrznie:
service binding `SMS` → klasa `Sms` → `notify()`. Limit dobowy jest wspólny.

## Decyzje

- **Bez danych klienta** w SMS-ie: stały tekst, a strona przekazuje Workerowi tylko token Turnstile
  (tajemnica adwokacka, RODO).
- **Osobny Worker**, bo klucz bramki nie może być w publicznym kodzie strony. Webhook Web3Forms
  wymaga płatnego planu i także potrzebowałby pośrednika.
- **Bez adresu strony w treści**, bo SMSAPI może blokować wiadomości z linkiem (błąd 94).
- **Ochrona:** Turnstile, dozwolone tylko strony z `ALLOWED_ORIGINS`, limit `DAILY_LIMIT` (20) na dobę
  czasu warszawskiego. Nieudana wysyłka też zużywa limit.

## Nadawca

`SMS_FROM` w `wrangler.jsonc`. Tymczasowo „AuraExpert”; po zatwierdzeniu pola „Kancelaria” w SMSAPI
zmienić wartość i uruchomić `npm run deploy`.

## Sekrety (Cloudflare → Workers → kancelaria-sms → Settings → Variables and Secrets)

| Nazwa | Wartość |
|---|---|
| `SMSAPI_TOKEN` | token API z panelu SMSAPI |
| `SMS_TO` | numer odbiorcy, np. `48XXXXXXXXX` |
| `TURNSTILE_SECRET` | klucz widżetu „idzik.org.pl formularz kontaktowy” |

Wszystkie trzy dodawaj jako typ **Secret**: zmienne typu Text znikają przy `npm run deploy`.
Brak któregokolwiek = odpowiedź 503 i żaden SMS nie wychodzi.

## Praca z kodem

`npm test` uruchamia testy, `npm run deploy` publikuje. Wynik każdej wysyłki jest w logach Workera.
