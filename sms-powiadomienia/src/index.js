import { DurableObject, WorkerEntrypoint } from "cloudflare:workers";
import { notify } from "./notify.js";

// Licznik SMS-ów z bieżącego dnia. Jeden obiekt, więc limit jest dokładny.
export class DailyLimit extends DurableObject {
  async take(day, max) {
    const saved = await this.ctx.storage.get("counter");
    const count = saved?.day === day ? saved.count : 0;
    if (count >= max) return false;
    await this.ctx.storage.put("counter", { day, count: count + 1 });
    return true;
  }
}

const deps = (env) => ({
  fetchFn: (url, init) => fetch(url, init),
  take: (day, max) => env.LIMIT.getByName("sms").take(day, max),
  log: (entry) => console.log(JSON.stringify(entry)),
});

// Wejście wewnętrzne dla Workerów z tego konta (service binding), niedostępne z internetu.
// Korzysta z niego kancelaria-worker, czyli strony rozwodowe.
export class Sms extends WorkerEntrypoint {
  notify() {
    return notify(this.env, deps(this.env));
  }
}

export default {
  // Brak publicznego adresu: jedyne wejście to klasa Sms.
  fetch: () => new Response(null, { status: 404 }),
};
