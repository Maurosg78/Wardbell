import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The invitation screen of the companion page (ADR 0010): one screen, the patient's first
 * name, "Sí" or "No". Fake DOM and scripted `fetch`; invented data only.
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

const TOKEN = 'A'.repeat(43);
type Reply = { status: number; body?: unknown };
type Call = { method: string; url: string; body: Record<string, unknown> };
let root: El;
let calls: Call[];
const replace = vi.fn();
const replaceState = vi.fn();

async function boot(script: (c: Call) => Reply) {
  calls = [];
  root = new El('main');
  vi.stubGlobal('document', {
    getElementById: () => root,
    createElement: (t: string) => new El(t),
    createTextNode: (d: string) => new Text(d),
    documentElement: new El('html'),
  });
  vi.stubGlobal('Node', El);
  vi.stubGlobal('navigator', { language: 'es-ES' });
  vi.stubGlobal('location', { pathname: '/c/claim', hash: `#${TOKEN}`, replace });
  vi.stubGlobal('history', { replaceState });
  vi.stubGlobal('indexedDB', {
    open: () => {
      const req: Record<string, unknown> = {};
      setTimeout(() => {
        req.result = {
          createObjectStore: () => undefined,
          transaction: () => {
            const tx: Record<string, unknown> = {
              objectStore: () => ({ put: () => undefined }),
            };
            setTimeout(() => {
              (tx.oncomplete as () => void)();
            }, 0);
            return tx;
          },
        };
        (req.onsuccess as () => void)();
      }, 0);
      return req;
    },
  });
  vi.stubGlobal('crypto', {
    subtle: {
      generateKey: () => Promise.resolve({ publicKey: {}, privateKey: {} }),
      exportKey: () =>
        Promise.resolve({ kty: 'EC', crv: 'P-256', x: 'x'.repeat(43), y: 'y'.repeat(43) }),
    },
  });
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: { method?: string; body?: string }) => {
      const call = {
        method: init?.method ?? 'GET',
        url,
        body: init?.body ? (JSON.parse(init.body) as Record<string, unknown>) : {},
      };
      calls.push(call);
      const r = script(call);
      return Promise.resolve({
        ok: r.status < 400,
        status: r.status,
        json: () => Promise.resolve(r.body ?? {}),
      });
    }),
  );
  vi.stubGlobal(
    'setInterval',
    vi.fn(() => 1),
  );
  vi.stubGlobal('setTimeout', (f: () => void) => {
    queueMicrotask(f);
    return 1;
  });
  vi.stubGlobal('clearInterval', vi.fn());
  vi.resetModules();
  const mod = '../web/companion/app.js';
  await import(/* @vite-ignore */ `${mod}?t=${String(Math.random())}`);
  await flush();
}
const flush = async () => {
  for (let i = 0; i < 40; i++) await Promise.resolve();
};
const typeName = (v: string) => {
  const input = root.find((e) => e.tag === 'input')!;
  (input as unknown as { value: string }).value = v;
  input.listeners.get('input')!({});
};

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockClear();
  replaceState.mockClear();
});

describe('companion invitation screen', () => {
  it('asks what kind of link it is with POST and shows one screen with a name field', async () => {
    await boot((c) =>
      c.url.endsWith('/info')
        ? { status: 200, body: { kind: 'invite', clinicName: 'Clínica Ficticia' } }
        : { status: 404 },
    );
    expect(calls.map((c) => `${c.method} ${c.url}`)).toEqual(['POST /api/claim/info']);
    expect(replaceState).toHaveBeenCalled(); // the token leaves the address bar
    expect(root.text()).toContain('Invitación para recibir avisos');
    expect(root.text()).toContain(
      'Clínica Ficticia: una persona le ha designado como acompañante para recibir actualizaciones sobre su procedimiento actual por WhatsApp o SMS. ¿Quiere recibirlas?',
    );
    expect(root.text()).toContain('Nombre de pila de la persona a la que acompaña');
    expect(root.text()).not.toMatch(/Lucía|clínica de|quirófano/);
    root.button('Sí, quiero recibirlos');
    root.button('No');
  });

  it('keeps "Sí" disabled until a name is typed and sends it with the request', async () => {
    await boot((c) => {
      if (c.url.endsWith('/info'))
        return { status: 200, body: { kind: 'invite', clinicName: 'Clínica Ficticia' } };
      return { status: 200, body: { status: 'linked' } };
    });
    const yes = root.button('Sí, quiero recibirlos') as unknown as { disabled: boolean } & El;
    expect(yes.attrs.get('disabled')).toBe('');
    typeName('  Francisco ');
    expect((yes as unknown as { disabled: boolean }).disabled).toBe(false);
    yes.listeners.get('click')!({});
    await flush();
    const req = calls.find((c) => c.url.endsWith('/request'))!;
    expect(req.body).toMatchObject({
      token: TOKEN,
      patientName: 'Francisco',
      privacyAccepted: true,
    });
    expect(replace).toHaveBeenCalledWith('/c');
  });

  it('shows "no coincide" and the attempts left without ever saying how close it was', async () => {
    await boot((c) =>
      c.url.endsWith('/info')
        ? { status: 200, body: { kind: 'invite', clinicName: 'Clínica Ficticia' } }
        : { status: 200, body: { status: 'name_mismatch', attemptsLeft: 2 } },
    );
    typeName('Luis');
    root.button('Sí, quiero recibirlos').listeners.get('click')!({});
    await flush();
    expect(root.text()).toContain('No coincide. Pruebe con el nombre por el que le conoce.');
    expect(root.text()).toContain('Intentos que le quedan: 2');
    expect(replace).not.toHaveBeenCalled();
    // What the person typed is still there after the redraw.
    expect(root.find((e) => e.tag === 'input')!.attrs.get('value')).toBe('Luis');
  });

  it('closes with a clear message after the third miss', async () => {
    await boot((c) =>
      c.url.endsWith('/info')
        ? { status: 200, body: { kind: 'invite', clinicName: 'Clínica Ficticia' } }
        : { status: 200, body: { status: 'blocked' } },
    );
    typeName('Luis');
    root.button('Sí, quiero recibirlos').listeners.get('click')!({});
    await flush();
    expect(root.text()).toContain('Acérquese al mostrador de la clínica');
    expect(root.find((e) => e.tag === 'input')).toBeUndefined();
  });

  it('"No" needs no typing, tells the server and confirms', async () => {
    await boot((c) =>
      c.url.endsWith('/info')
        ? { status: 200, body: { kind: 'invite', clinicName: 'Clínica Ficticia' } }
        : { status: 200, body: {} },
    );
    root.button('No').listeners.get('click')!({});
    await flush();
    expect(calls.at(-1)).toMatchObject({
      method: 'POST',
      url: '/api/claim/decline',
      body: { token: TOKEN },
    });
    expect(root.text()).toContain('No recibirá avisos');
  });

  it('shows the invalid-link message for an unknown token', async () => {
    await boot(() => ({ status: 404 }));
    expect(root.text()).toContain('Este enlace no es válido');
  });

  it('a QR link keeps the short-code screen', async () => {
    await boot((c) =>
      c.url.endsWith('/info') ? { status: 200, body: { kind: 'qr' } } : { status: 404 },
    );
    expect(root.text()).toContain('Avisos de la clínica');
    expect(root.find((e) => e.tag === 'input' && e.attrs.get('type') === 'checkbox')).toBeDefined();
    expect(root.find((e) => e.attrs.get('id') === 'pname')).toBeUndefined();
  });
});
