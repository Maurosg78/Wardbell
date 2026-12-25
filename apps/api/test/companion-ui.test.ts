import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * Behaviour of the companion page's script (ADR 0009) with a minimal fake DOM and a
 * scripted `fetch`: no browser needed. Invented data only.
 */
class El {
  tag: string;
  children: (El | string)[] = [];
  attrs = new Map<string, string>();
  listeners = new Map<string, (ev: unknown) => void>();
  className = '';
  lang = '';
  constructor(tag: string) {
    this.tag = tag;
  }
  append(...c: (El | string | Text)[]): void {
    for (const x of c) this.children.push(x instanceof Text ? x.data : x);
  }
  replaceChildren(...c: El[]): void {
    this.children = [];
    this.append(...c);
  }
  setAttribute(k: string, v: string): void {
    this.attrs.set(k, v);
  }
  addEventListener(k: string, f: (ev: unknown) => void): void {
    this.listeners.set(k, f);
  }
  set textContent(v: string) {
    this.children = v === '' ? [] : [v];
  }
  get textContent(): string {
    return this.text();
  }
  text(): string {
    return this.children.map((c) => (typeof c === 'string' ? c : c.text())).join(' ');
  }
  find(pred: (e: El) => boolean): El | undefined {
    for (const c of this.children) {
      if (typeof c === 'string') continue;
      if (pred(c)) return c;
      const f = c.find(pred);
      if (f) return f;
    }
    return undefined;
  }
  button(label: string): El {
    const b = this.find((e) => e.tag === 'button' && e.text().includes(label));
    if (!b) throw new Error(`no button "${label}" in: ${this.text()}`);
    return b;
  }
}
class Text {
  data: string;
  constructor(d: string) {
    this.data = d;
  }
}

const TIMELINE = {
  firstName: 'Lucía',
  caseCode: 'ABCD',
  clinicPhone: '+34 600 000 000',
  language: 'es',
  lastUpdateAt: '2026-12-23T10:00:00.000Z',
  entries: [
    {
      at: '2026-12-23T10:00:00.000Z',
      label: 'En quirófano',
      kind: 'info',
      place: null,
      placeInfo: null,
      delay: null,
    },
  ],
  bell: { state: 'available', requestedAt: null, availableAt: null },
};
type Reply = { status: number; body?: unknown; serverTime?: number } | 'network';
const json = (r: Reply) =>
  r === 'network'
    ? Promise.reject(new TypeError('network'))
    : Promise.resolve({
        ok: r.status < 400,
        status: r.status,
        headers: {
          get: (n: string) => (n === 'x-wb-time' && r.serverTime ? String(r.serverTime) : null),
        },
        json: () => Promise.resolve(r.body ?? {}),
      });

const sent: { url: string; proof: string | undefined }[] = [];
let root: El;
let liveEl: El;
let tick: () => void = () => undefined;
async function boot(script: (method: string, url: string) => Reply) {
  root = new El('main');
  liveEl = new El('div');
  vi.stubGlobal('document', {
    getElementById: (id: string) => (id === 'live' ? liveEl : root),
    createElement: (t: string) => new El(t),
    createTextNode: (d: string) => new Text(d),
    documentElement: new El('html'),
  });
  vi.stubGlobal('Node', El);
  vi.stubGlobal('navigator', { language: 'es-ES' });
  vi.stubGlobal('location', { pathname: '/c', hash: '', replace: vi.fn() });
  vi.stubGlobal('history', { replaceState: vi.fn() });
  // The device key the phone would hold (ADR 0011); requests are signed with it.
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
  vi.stubGlobal('indexedDB', {
    open: () => {
      const req: Record<string, unknown> = {};
      queueMicrotask(() => {
        req.result = {
          createObjectStore: () => undefined,
          transaction: () => ({
            objectStore: () => ({
              get: () => {
                const g: Record<string, unknown> = { result: pair };
                queueMicrotask(() => {
                  (g.onsuccess as () => void)();
                });
                return g;
              },
            }),
          }),
        };
        (req.onsuccess as () => void)();
      });
      return req;
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, init?: { method?: string; headers?: Record<string, string> }) => {
      sent.push({ url: _url, proof: init?.headers?.['x-wb-proof'] });
      return json(script(init?.method ?? 'GET', _url));
    }),
  );
  vi.stubGlobal(
    'setInterval',
    vi.fn((f: () => void) => {
      tick = f;
      return 1;
    }),
  );
  vi.stubGlobal('clearInterval', vi.fn());
  vi.resetModules();
  const mod = '../web/companion/app.js';
  await import(/* @vite-ignore */ `${mod}?t=${String(Math.random())}`);
  await flush();
}
// The request signature uses real WebCrypto, which finishes outside the microtask queue.
const flush = async () => {
  for (let i = 0; i < 10; i++) await new Promise((r) => setTimeout(r, 5));
};

afterEach(() => vi.unstubAllGlobals());

describe('companion page: proof of possession (ADR 0011)', () => {
  it('signs the timeline request, and retries once with the server clock after a 401', async () => {
    sent.length = 0;
    let first = true;
    await boot((_m, u) => {
      if (!u.includes('/timeline')) return { status: 404 };
      if (first) {
        first = false;
        return { status: 401, body: { error: 'no_access' }, serverTime: 1_800_000_000 };
      }
      return { status: 200, body: TIMELINE };
    });
    const t = sent.filter((x) => x.url.includes('/timeline'));
    expect(t).toHaveLength(2);
    for (const x of t) expect(x.proof).toMatch(/^v1\.\d{9,11}\.[\w-]{16,}\.[\w-]{86}$/);
    expect(t[1]!.proof!.split('.')[1]).toBe('1800000000'); // the second one uses the server's time
    expect(root.text()).toContain('En quirófano');
  });
});

describe('companion page: failures are visible and retryable', () => {
  it('a failed first load shows the error and a retry button, not an endless "one moment"', async () => {
    let up = false;
    await boot((_m, u) =>
      u.includes('/timeline')
        ? up
          ? { status: 200, body: TIMELINE }
          : { status: 429, body: { error: 'rate_limited' } }
        : { status: 404 },
    );
    expect(root.text()).not.toContain('Un momento');
    expect(root.text()).toContain('Hay muchas peticiones');
    const retry = root.button('Reintentar');
    up = true;
    retry.listeners.get('click')!({});
    await flush();
    expect(root.text()).toContain('Avisos para');
    expect(root.text()).toContain('En quirófano');
    expect(root.text()).not.toContain('Reintentar');
  });

  it('a network failure on first load also offers a retry', async () => {
    await boot(() => 'network');
    expect(root.text()).toContain('No se pudieron cargar los avisos');
    expect(root.button('Reintentar')).toBeDefined();
  });

  it('a failed alert stays on screen after the timeline reloads fine, with a retry', async () => {
    let ringOk = false;
    const rings: string[] = [];
    await boot((m, u) => {
      if (u.includes('/timeline')) return { status: 200, body: TIMELINE };
      rings.push(m);
      return ringOk ? { status: 201, body: {} } : { status: 500, body: { error: 'x' } };
    });
    root.button('Avisar al equipo').listeners.get('click')!({});
    await flush();
    // The timeline was reloaded successfully, and the failure is still there.
    expect(root.text()).toContain('No pudimos confirmar');
    const again = root.button('Reintentar');
    ringOk = true;
    again.listeners.get('click')!({});
    await flush();
    expect(rings).toEqual(['POST', 'POST']);
    expect(root.text()).not.toContain('No pudimos confirmar');
  });

  it('the alert error clears once the bell shows as pending', async () => {
    let pending = false;
    await boot((_m, u) => {
      if (u.includes('/timeline'))
        return {
          status: 200,
          body: {
            ...TIMELINE,
            bell: pending
              ? {
                  state: 'pending',
                  requestedAt: '2026-12-23T10:05:00.000Z',
                  availableAt: '2026-12-23T11:05:00.000Z',
                }
              : TIMELINE.bell,
          },
        };
      return { status: 500 };
    });
    root.button('Avisar al equipo').listeners.get('click')!({});
    await flush();
    expect(root.text()).toContain('No pudimos confirmar');
    pending = true; // e.g. the first request did reach the server after all
    root.button('Reintentar').listeners.get('click')!({});
    await flush();
    expect(root.text()).not.toContain('No pudimos confirmar');
    expect(root.text()).toContain('Aviso enviado a las');
  });

  it('the failed-alert text does not claim the alert was not sent (it may have been accepted)', async () => {
    await boot((_m, u) =>
      u.includes('/timeline') ? { status: 200, body: TIMELINE } : { status: 500, body: {} },
    );
    root.button('Avisar al equipo').listeners.get('click')!({});
    await flush();
    expect(root.text()).toContain('No pudimos confirmar que el aviso haya llegado');
    expect(root.text()).not.toMatch(/NO se ha enviado|was NOT sent/);
  });
});

describe('companion page: screen readers', () => {
  const withEntry = (label: string, at: string) => ({
    ...TIMELINE,
    entries: [...TIMELINE.entries, { ...TIMELINE.entries[0]!, label, at }],
  });

  it('keeps a single live region for what is new, and the page itself is not live', async () => {
    await boot(() => ({ status: 200, body: TIMELINE }));
    expect(root.attrs.get('aria-live')).toBeUndefined();
    expect(liveEl.text()).toBe(''); // the first load announces nothing
  });

  it('a refresh with nothing new redraws nothing and announces nothing', async () => {
    await boot(() => ({ status: 200, body: TIMELINE }));
    const before = [...root.children];
    tick();
    await flush();
    expect(root.children.length).toBe(before.length);
    expect(root.children.every((c, i) => c === before[i])).toBe(true); // same DOM nodes
    expect(liveEl.text()).toBe('');
  });

  it('a new update is announced once, and only that update', async () => {
    let body: unknown = TIMELINE;
    await boot(() => ({ status: 200, body }));
    body = withEntry('En recuperación', '2026-12-23T10:30:00.000Z');
    tick();
    await flush();
    expect(liveEl.text()).toBe('Nuevo aviso: En recuperación');
    expect(liveEl.text()).not.toContain('En quirófano');
    tick(); // the same data again: nothing more to say
    await flush();
    expect(liveEl.text()).toBe('Nuevo aviso: En recuperación');
  });

  it('the team answering the alert is announced', async () => {
    let bell: unknown = {
      state: 'pending',
      requestedAt: '2026-12-23T10:05:00.000Z',
      availableAt: '2026-12-23T11:05:00.000Z',
    };
    await boot(() => ({ status: 200, body: { ...TIMELINE, bell } }));
    bell = {
      state: 'answered',
      requestedAt: '2026-12-23T10:05:00.000Z',
      availableAt: '2026-12-23T11:05:00.000Z',
    };
    tick();
    await flush();
    expect(liveEl.text()).toContain('El equipo ha contestado');
  });

  it('pressing the alert button: available → pending is announced, so the person knows it registered', async () => {
    let rung = false;
    await boot((m, u) => {
      if (u.includes('/timeline'))
        return {
          status: 200,
          body: {
            ...TIMELINE,
            bell: rung
              ? {
                  state: 'pending',
                  requestedAt: '2026-12-23T10:05:00.000Z',
                  availableAt: '2026-12-23T11:05:00.000Z',
                }
              : TIMELINE.bell,
          },
        };
      rung = m === 'POST';
      return { status: 201, body: {} };
    });
    expect(liveEl.text()).toBe('');
    root.button('Avisar al equipo').listeners.get('click')!({});
    await flush();
    expect(liveEl.text()).toContain('Aviso enviado a las');
    expect(liveEl.text()).toContain('Aún no hay respuesta del equipo');
    // Only what the system can verify: it never claims that someone has seen the alert.
    expect(liveEl.text() + root.text()).not.toMatch(/ha visto|has it on screen|lo han visto/);
    expect(root.text()).not.toContain('Avisar al equipo'); // the button is gone, hence the announcement
    // Later refreshes with the same state say nothing more.
    const said = liveEl.text();
    tick();
    await flush();
    expect(liveEl.text()).toBe(said);
  });

  it('a new update and the alert registering in the same refresh are both announced', async () => {
    let step = 0;
    await boot(() => ({
      status: 200,
      body:
        step === 0
          ? TIMELINE
          : {
              ...TIMELINE,
              entries: [
                ...TIMELINE.entries,
                {
                  ...TIMELINE.entries[0]!,
                  label: 'En recuperación',
                  at: '2026-12-23T10:30:00.000Z',
                },
              ],
              bell: {
                state: 'pending',
                requestedAt: '2026-12-23T10:31:00.000Z',
                availableAt: '2026-12-23T11:31:00.000Z',
              },
            },
    }));
    step = 1;
    tick();
    await flush();
    expect(liveEl.text()).toContain('Nuevo aviso: En recuperación');
    expect(liveEl.text()).toContain('Aviso enviado a las');
  });
});
