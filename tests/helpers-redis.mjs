// Small in-memory stand-in for the Upstash commands the site uses (tests and previews only).
import { SAVE_LUA } from '../server/fna-share-store.mjs';
export function memRedis() {
  const m = new Map(), H = (k) => { if (!m.has(k)) m.set(k, new Map()); return m.get(k); };
  const run = async ([cmd, key, ...a]) => {
    switch (cmd) {
      case 'HSET': for (let i = 0; i < a.length; i += 2) H(key).set(a[i], String(a[i + 1])); return a.length / 2;
      case 'HMGET': return a.map((f) => (m.has(key) ? H(key).get(f) ?? null : null));
      case 'HDEL': a.forEach((f) => m.has(key) && H(key).delete(f)); return a.length;
      case 'HGETALL': return m.has(key) ? [...H(key)].flat() : [];
      case 'INCR': m.set(key, (m.get(key) || 0) + 1); return m.get(key);
      case 'EXPIRE': case 'EXPIREAT': return 1;
      case 'SET': if (a.includes('NX') && m.has(key)) return null; m.set(key, a[0]); return 'OK';
      case 'GETEX': return m.get(key) ?? null;
      case 'DEL': return m.delete(key) ? 1 : 0;
      case 'EVAL': {
        if (key !== SAVE_LUA) return 1; // rate limiter
        const [, k, rev, blob] = a;
        if (!m.has(k)) return -2;
        if (H(k).get('status') !== 'open') return -1;
        if (H(k).get('rev') !== rev) return 0;
        H(k).set('blob', blob); H(k).set('rev', String(+rev + 1)); return +rev + 1;
      }
      default: throw new Error('Unsupported ' + cmd);
    }
  };
  run.m = m; return run;
}
