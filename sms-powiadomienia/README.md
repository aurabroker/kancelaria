# SMS po zgłoszeniu z formularza stron rozwodowych

Worker `kancelaria-sms` wysyła SMS przez SMSAPI. Woła go `kancelaria-worker` (osobne
repozytorium; rozwod.waw.pl i strony dzielnicowe) po przyjęciu zgłoszenia: service binding
`SMS` → klasa `Sms` → `notify()`. Z internetu nie jest dostępny. Formularz idzik.org.pl z niego
nie korzysta.

## Decyzje

- **Bez danych klienta:** do bramki trafia tylko stały tekst (tajemnica adwokacka, RODO).
- **Bez adresu strony w treści**, bo SMSAPI może blokować wiadomości z linkiem (błąd 94).
- **Limit** `DAILY_LIMIT` (20) na dobę czasu warszawskiego, wspólny dla wszystkich stron.
  Nieudana wysyłka też go zużywa.

## Nadawca

`SMS_FROM` w `wrangler.jsonc`. Tymczasowo „AuraExpert”; po zatwierdzeniu pola „Kancelaria”
w SMSAPI zmienić wartość i uruchomić `npm run deploy`.

## Sekrety (Cloudflare → Workers → kancelaria-sms → Settings → Variables and Secrets)

| Nazwa | Wartość |
|---|---|
| `SMSAPI_TOKEN` | token API z panelu SMSAPI |
| `SMS_TO` | numer odbiorcy, np. `48XXXXXXXXX` |

Dodawaj jako typ **Secret**: zmienne typu Text znikają przy `npm run deploy`.

## Praca z kodem

`npm test` uruchamia testy, `npm run deploy` publikuje. Wynik każdej wysyłki jest w logach Workera.
