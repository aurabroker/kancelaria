import { DurableObject } from "cloudflare:workers";
import { handle } from "./handler.js";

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

export default {
  fetch(request, env) {
    return handle(request, env, {
      fetchFn: (url, init) => fetch(url, init),
      take: (day, max) => env.LIMIT.getByName("sms").take(day, max),
      log: (entry) => console.log(JSON.stringify(entry)),
    });
  },
};
