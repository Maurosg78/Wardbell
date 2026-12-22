// Staff console (hito B web, PROVISIONAL). Vanilla JS, no dependencies, no inline
// script, and no HTML is ever built from data: every value goes in via textContent.
// Passive refreshes never extend the server's 5-minute idle lock, so a screen left
// alone locks itself; the lock screen says so.
const app = document.getElementById('app');
const REFRESH_MS = 15000;
const UNDO_MS = 5000;
const state = {
  snap: null,
  selected: null,
  error: '',
  undo: null,
  locked: false,
  form: 'login',
  stationPending: null, // null = this screen is not paired; otherwise the clinic's pending Bells
};
let timer = null;
let stationTimer = null;

function h(tag, attrs, ...children) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (k === 'class') el.className = v;
    else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, '');
    else if (v !== false && v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    el.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return el;
}

async function api(method, url, body) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: body ? { 'content-type': 'application/json' } : {},
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error ?? 'error'), { status: res.status });
  return data;
}

const MESSAGES = {
  forbidden: 'No se pudo completar. Revise los datos.',
  invalid_input: 'Datos no válidos. Revise el formulario.',
  conflict: 'No se puede hacer ahora (por ejemplo, hay una Campana pendiente).',
  busy: 'El sistema está ocupado. Vuelva a intentarlo en unos segundos.',
  not_found: 'No encontrado.',
  unauthenticated: 'Código no válido o caducado.',
  undo_window_closed: 'Ya pasaron los 5 segundos para deshacer.',
};
const say = (e) => MESSAGES[e.message] ?? 'Ha ocurrido un error.';

function clock(iso) {
  return new Date(iso).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
}

async function load(passive) {
  try {
    state.snap = await api('GET', '/api/staff/console' + (passive ? '?passive=1' : ''));
    state.locked = false;
    stopStation();
    if (state.selected && !state.snap.cases.some((c) => c.caseId === state.selected)) {
      state.selected = null;
    }
    schedule();
  } catch (e) {
    if (e.status === 401) {
      state.snap = null;
      state.locked = true;
      stop();
      startStation();
    } else if (!passive) {
      state.error = say(e);
    }
  }
  render();
}

function schedule() {
  stop();
  timer = setInterval(() => void load(true), REFRESH_MS);
}
function stop() {
  if (timer) clearInterval(timer);
  timer = null;
}

// Locked screen: the station's own credential reveals only HOW MANY Bells are pending in
// this clinic (ADR 0008). Never a name, a code or a case.
async function pollStation() {
  try {
    const r = await api('GET', '/api/station/bells');
    state.stationPending = r.pending;
  } catch {
    state.stationPending = null;
  }
  if (!state.snap) render();
}
function startStation() {
  stopStation();
  void pollStation();
  stationTimer = setInterval(() => void pollStation(), REFRESH_MS);
}
function stopStation() {
  if (stationTimer) clearInterval(stationTimer);
  stationTimer = null;
}

function pairView() {
  return h(
    'form',
    {
      class: 'card',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(ev.target));
        try {
          state.error = '';
          await api('POST', '/api/station/pair', { code: d.code.trim() });
          ev.target.reset();
          state.form = 'login';
          startStation();
        } catch (e) {
          state.error = e.status === 429 ? 'Demasiados intentos. Espere un minuto.' : say(e);
          render();
        }
      },
    },
    h('h2', {}, 'Vincular este puesto'),
    h(
      'p',
      { class: 'muted' },
      'Un administrador de la clínica genera el código. Vinculado, este puesto muestra cuántas Campanas hay pendientes aunque la sesión esté bloqueada; solo el número.',
    ),
    field('Código del puesto', 'code', { autocomplete: 'one-time-code' }),
    h('p', {}, h('button', { class: 'primary', type: 'submit' }, 'Vincular')),
  );
}

function field(label, name, opts = {}) {
  const input = h('input', {
    id: name,
    name,
    type: opts.type ?? 'text',
    autocomplete: opts.autocomplete ?? 'off',
    required: true,
    maxlength: opts.max ?? 128,
    inputmode: opts.inputmode,
  });
  return h('div', {}, h('label', { for: name }, label), input);
}

function authView() {
  if (state.form === 'pair')
    return [
      pairView(),
      h(
        'p',
        {},
        h(
          'button',
          {
            type: 'button',
            onclick: () => {
              state.form = 'login';
              state.error = '';
              render();
            },
          },
          'Volver',
        ),
      ),
    ];
  const isActivate = state.form === 'activate';
  const form = h(
    'form',
    {
      class: 'card',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(ev.target));
        try {
          state.error = '';
          if (isActivate)
            await api('POST', '/api/staff/activate', {
              code: d.code.trim(),
              username: d.username,
              password: d.password,
            });
          else
            await api('POST', '/api/staff/login', { username: d.username, password: d.password });
          ev.target.reset();
          await load(false);
        } catch (e) {
          state.error = e.status === 429 ? 'Demasiados intentos. Espere un minuto.' : say(e);
          render();
        }
      },
    },
    h('h2', {}, isActivate ? 'Primer acceso' : 'Entrar'),
    isActivate
      ? field('Código de alta (se lo entrega su administrador)', 'code', {
          autocomplete: 'one-time-code',
        })
      : null,
    field('Usuario', 'username', { autocomplete: 'username', max: 40 }),
    field('Clave' + (isActivate ? ' (mínimo 12 caracteres)' : ''), 'password', {
      type: 'password',
      autocomplete: isActivate ? 'new-password' : 'current-password',
    }),
    h(
      'p',
      {},
      h('button', { class: 'primary', type: 'submit' }, isActivate ? 'Crear acceso' : 'Entrar'),
    ),
    h(
      'p',
      {},
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            state.form = isActivate ? 'login' : 'activate';
            state.error = '';
            render();
          },
        },
        isActivate ? 'Ya tengo acceso' : 'Primer acceso con código',
      ),
    ),
    h(
      'p',
      {},
      h(
        'button',
        {
          type: 'button',
          onclick: () => {
            state.form = 'pair';
            state.error = '';
            render();
          },
        },
        'Vincular este puesto',
      ),
    ),
  );
  return [
    state.locked
      ? h(
          'div',
          { class: 'notice' },
          'Sesión bloqueada por inactividad (o sin iniciar). Vuelva a entrar para ver los casos.' +
            (state.stationPending === null
              ? ' Este puesto no está vinculado: bloqueada, no avisa de las Campanas.'
              : ' Este puesto solo muestra cuántas Campanas hay pendientes.'),
        )
      : null,
    state.stationPending > 0
      ? h(
          'div',
          { class: 'notice', role: 'status' },
          `${state.stationPending} ${state.stationPending === 1 ? 'Campana pendiente' : 'Campanas pendientes'} en la clínica. Entre para atender.`,
        )
      : null,
    form,
  ];
}

function caseList() {
  const { cases } = state.snap;
  return h(
    'section',
    { class: 'card' },
    h('h2', {}, 'Casos abiertos'),
    cases.length === 0 ? h('p', { class: 'muted' }, 'No hay casos abiertos.') : null,
    h(
      'ul',
      { class: 'cases' },
      cases.map((c) =>
        h(
          'li',
          {},
          h(
            'button',
            {
              type: 'button',
              'aria-current': c.caseId === state.selected,
              onclick: () => {
                state.selected = c.caseId;
                state.error = '';
                render();
              },
            },
            h(
              'span',
              {},
              c.bellPending ? h('span', { class: 'dot', title: 'Campana pendiente' }) : null,
              c.firstName,
              ' · ',
              c.publicCode,
            ),
            h(
              'span',
              { class: 'muted' },
              c.lastUpdateAt ? 'último ' + clock(c.lastUpdateAt) : 'sin avisos',
            ),
          ),
        ),
      ),
    ),
  );
}

function casePanel() {
  const c = state.snap.cases.find((x) => x.caseId === state.selected);
  if (!c) return h('section', { class: 'card' }, h('p', { class: 'muted' }, 'Elija un caso.'));
  const canSend = ['admission', 'nurse'].includes(state.snap.role);
  const canAnswer = ['nurse', 'clinic_admin'].includes(state.snap.role);
  const bell = state.snap.bells.find((b) => b.caseId === c.caseId);
  let chosen = null;
  const place = h(
    'select',
    { id: 'place' },
    h('option', { value: '' }, '— sin lugar —'),
    state.snap.catalog.places.map((p) => h('option', { value: p.id }, p.label)),
  );
  const delay = h(
    'select',
    { id: 'delay' },
    h('option', { value: '' }, '— sin demora —'),
    state.snap.catalog.delays.map((d) => h('option', { value: d.id }, d.label)),
  );
  const send = h(
    'button',
    { class: 'primary', type: 'button', disabled: true },
    bell && canAnswer ? 'Enviar y contestar la Campana' : 'Enviar',
  );
  const buttons = state.snap.catalog.statuses.map((s) => {
    const b = h(
      'button',
      {
        type: 'button',
        'aria-pressed': false,
        onclick: () => {
          chosen = s.id;
          buttons.forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
          send.disabled = !canSend;
        },
      },
      s.label,
    );
    return b;
  });
  send.addEventListener('click', async () => {
    if (!chosen) return;
    try {
      state.error = '';
      const sent = await api('POST', `/api/staff/cases/${c.caseId}/statuses`, {
        catalogStatusId: chosen,
        placeOptionId: place.value || undefined,
        delayOptionId: delay.value || undefined,
      });
      if (bell && canAnswer)
        await api('POST', `/api/staff/bell/${bell.bellId}/answer`, { statusEventId: sent.eventId });
      state.undo = { eventId: sent.eventId, until: Date.now() + UNDO_MS };
      setTimeout(() => {
        state.undo = null;
        render();
      }, UNDO_MS);
      await load(false);
    } catch (e) {
      state.error = say(e);
      render();
    }
  });
  return h(
    'section',
    { class: 'card' },
    h('h2', {}, c.firstName + ' · ' + c.publicCode),
    bell
      ? h(
          'div',
          { class: 'notice' },
          h('span', { class: 'dot' }),
          `Campana pendiente desde las ${clock(bell.requestedAt)} (${bell.minutesPending} min)${bell.escalated ? ' · también en el mostrador' : ''}. Sin sonido; sigue hasta que enfermería conteste con un estado.`,
        )
      : null,
    canSend ? null : h('p', { class: 'muted' }, 'Su rol no envía estados.'),
    h('div', { class: 'statuses' }, buttons),
    h('label', { for: 'place' }, 'Lugar (opcional)'),
    place,
    h('label', { for: 'delay' }, 'Demora (opcional)'),
    delay,
    h('p', {}, send),
    state.undo
      ? h(
          'p',
          {},
          h(
            'button',
            {
              type: 'button',
              onclick: async () => {
                try {
                  await api('POST', `/api/staff/statuses/${state.undo.eventId}/undo`, {});
                  state.undo = null;
                  await load(false);
                } catch (e) {
                  state.error = say(e);
                  render();
                }
              },
            },
            'Deshacer (5 s)',
          ),
        )
      : null,
  );
}

function newCaseForm() {
  if (!['admission', 'clinic_admin'].includes(state.snap.role)) return null;
  return h(
    'form',
    {
      class: 'card',
      onsubmit: async (ev) => {
        ev.preventDefault();
        const d = Object.fromEntries(new FormData(ev.target));
        try {
          state.error = '';
          const created = await api('POST', '/api/staff/cases', {
            firstName: d.firstName,
            lastInitial: d.lastInitial.toUpperCase(),
            authorization: { grantedBy: d.grantedBy, textVersion: 'v0.1' },
            contacts: [
              { phone: d.phone.replace(/\s+/g, ''), role: 'primary', language: d.language },
            ],
          });
          ev.target.reset();
          state.selected = created.caseId;
          await load(false);
        } catch (e) {
          state.error = say(e);
          render();
        }
      },
    },
    h('h2', {}, 'Nuevo caso'),
    field('Nombre de pila del paciente', 'firstName', { max: 40 }),
    field('Inicial del primer apellido', 'lastInitial', { max: 1 }),
    field('Quién autoriza (paciente, o persona con permiso)', 'grantedBy', { max: 80 }),
    field('Teléfono del acompañante principal (+34…)', 'phone', {
      type: 'tel',
      inputmode: 'tel',
      max: 16,
    }),
    h('label', { for: 'language' }, 'Idioma del acompañante'),
    h(
      'select',
      { id: 'language', name: 'language' },
      h('option', { value: 'es' }, 'Español'),
      h('option', { value: 'en' }, 'English'),
    ),
    h(
      'p',
      { class: 'muted' },
      'La autorización del paciente debe estar dada antes de crear el caso.',
    ),
    h('p', {}, h('button', { class: 'primary', type: 'submit' }, 'Crear caso')),
  );
}

function mainView() {
  const { stale, bells } = state.snap;
  return [
    h(
      'header',
      { class: 'bar' },
      h('h1', {}, 'WardBell · Consola'),
      h(
        'div',
        {},
        h('span', { class: 'muted' }, 'Rol: ' + state.snap.role + ' '),
        h(
          'button',
          {
            type: 'button',
            onclick: async () => {
              await api('POST', '/api/staff/logout', {}).catch(() => {});
              state.snap = null;
              state.selected = null;
              stop();
              render();
            },
          },
          'Salir',
        ),
      ),
    ),
    bells.length
      ? h(
          'div',
          { class: 'notice' },
          h('span', { class: 'dot' }),
          `${bells.length} Campana(s) pendiente(s): ` +
            bells.map((b) => `${b.publicCode} (${b.minutesPending} min)`).join(', '),
        )
      : null,
    stale.length
      ? h(
          'div',
          { class: 'notice' },
          'Sin avisos hace tiempo: ' +
            stale.map((s) => `${s.publicCode} (${s.minutesSince} min)`).join(', ') +
            '. Es un recordatorio solo para el personal.',
        )
      : null,
    h('div', { class: 'grid' }, h('div', {}, caseList(), newCaseForm()), casePanel()),
  ];
}

function render() {
  const parts = [
    state.error ? h('div', { class: 'error', role: 'alert' }, state.error) : null,
    ...(state.snap ? mainView() : [h('h1', {}, 'WardBell · Consola del personal'), ...authView()]),
  ].filter((x) => x !== null && x !== undefined);
  app.replaceChildren(...parts);
}

render();
void load(false);
