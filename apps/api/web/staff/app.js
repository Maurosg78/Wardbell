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
  adm: null, // new-case flow: { step: 'form' | 'patient' | 'done', ... } (ADR 0010)
  channel: '', // 'fake' while messages are simulated (prototype)
  resend: {}, // contactId -> 'sent' | 'failed' after Admission sends a new link
  withdrawing: null, // contact whose withdrawal awaits the second press
  pendingRender: false, // a refresh arrived while somebody was typing
};
const AUTH_TEXT_VERSION = 'v0.2-borrador'; // the wording below; the DPO must approve it
const MAX_CONTACTS = 3; // D-017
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

const typing = () => {
  const el = document.activeElement;
  return !!el && ['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) && app.contains(el);
};

async function load(passive) {
  const before = JSON.stringify(state.snap);
  try {
    const fresh = await api('GET', '/api/staff/console' + (passive ? '?passive=1' : ''));
    // A reply that arrives while the tablet is with the patient is thrown away.
    if (state.adm?.step === 'patient') return;
    state.snap = fresh;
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
  // A refresh that brings nothing new, or arrives while someone types, does not redraw:
  // a redraw would take the cursor away (and the patient's tablet screen must not flicker).
  if (passive && state.snap && JSON.stringify(state.snap) === before) return;
  if (passive && typing()) {
    state.pendingRender = true;
    return;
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

// A bell that sways beside the name while the Bell request is unanswered (silent, calm).
function bellIcon() {
  return h('span', { class: 'bell-icon', role: 'img', 'aria-label': 'Campana pendiente' }, '🔔');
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
              class: c.bellPending ? 'bell-pending' : '',
              'aria-current': c.caseId === state.selected,
              onclick: () => {
                state.selected = c.caseId;
                state.error = '';
                render();
              },
            },
            h('span', {}, c.bellPending ? bellIcon() : null, c.firstName, ' · ', c.publicCode),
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
  const bell = state.snap.bells.find((b) => b.caseId === c.caseId);
  let chosen = null;
  // Each status admits only the places and delays that go with it (D-035): the choice of place
  // and delay appears only for a status that takes them, right under the status and beside Send.
  const place = h('select', { id: 'place' });
  const delay = h('select', { id: 'delay' });
  const placeField = h(
    'div',
    { class: 'field', hidden: true },
    h('label', { for: 'place' }, 'Lugar'),
    place,
  );
  const delayField = h(
    'div',
    { class: 'field', hidden: true },
    h('label', { for: 'delay' }, 'Demora'),
    delay,
  );
  // D-036: optional own text for the companion page, short and never clinical.
  const note = h('input', { id: 'note', type: 'text', maxlength: '80', autocomplete: 'off' });
  const noteField = h(
    'div',
    { class: 'field note-field' },
    h('label', { for: 'note' }, 'Mensaje propio (opcional, máximo 80 caracteres)'),
    note,
    h(
      'p',
      { class: 'muted' },
      'No escriba datos clínicos ni de salud. Lo verá solo la persona acompañante dentro de la página; el SMS nunca lo lleva.',
    ),
  );
  const hint = h(
    'p',
    { class: 'muted' },
    canSend ? 'Elija un estado.' : 'Su rol no envía estados.',
  );
  const send = h('button', { class: 'primary', type: 'button', disabled: true }, 'Enviar');
  const fill = (select, none, options) => {
    select.replaceChildren(
      h('option', { value: '' }, none),
      ...options.map((o) => h('option', { value: o.id }, o.label)),
    );
  };
  const offer = (st) => {
    const places = state.snap.catalog.places.filter(
      (p) => st.placeIds === null || st.placeIds.includes(p.id),
    );
    fill(place, '— sin lugar —', places);
    fill(delay, '— sin demora —', state.snap.catalog.delays);
    // With a single possible place there is nothing to choose: it comes selected.
    if (places.length === 1) place.value = places[0].id;
    placeField.hidden = places.length === 0;
    delayField.hidden = !st.allowsDelay;
    hint.textContent = '';
    send.textContent = (bell ? 'Enviar y contestar la Campana: «' : 'Enviar: «') + st.label + '»';
  };
  const group = (kind, title, note) => {
    const list = state.snap.catalog.statuses.filter((s) => s.kind === kind);
    if (!list.length) return null;
    return h(
      'div',
      { class: 'status-group' },
      h('h4', {}, title, h('span', { class: 'muted' }, ' · ' + note)),
      h(
        'div',
        { class: 'statuses' },
        list.map((s) => {
          const b = h(
            'button',
            {
              type: 'button',
              class: kind === 'action' ? 'action-status' : '',
              'aria-pressed': false,
              disabled: !canSend,
              onclick: () => {
                chosen = s.id;
                offer(s);
                for (const x of document.querySelectorAll('.statuses button')) {
                  x.setAttribute('aria-pressed', String(x === b));
                }
                send.disabled = !canSend;
              },
            },
            s.label,
          );
          return b;
        }),
      ),
    );
  };
  send.addEventListener('click', async () => {
    if (!chosen) return;
    try {
      state.error = '';
      const sent = await api('POST', `/api/staff/cases/${c.caseId}/statuses`, {
        catalogStatusId: chosen,
        placeOptionId: place.value || undefined,
        delayOptionId: delay.value || undefined,
        note: note.value.trim() || undefined,
      });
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
          bellIcon(),
          `Campana pendiente desde las ${clock(bell.requestedAt)} (${bell.minutesPending} min)${bell.escalated ? ' · también en el mostrador' : ''}. Sin sonido; sigue hasta que Admisión o enfermería envíe un estado de este caso.`,
        )
      : null,
    h('h3', {}, 'Enviar un estado'),
    group('info', 'Informan de dónde está la persona', 'en el orden del recorrido'),
    group('action', 'Piden algo al acompañante', 'necesitan que actúe'),
    canSend ? noteField : null,
    h('div', { class: 'send-bar' }, placeField, delayField, hint, send),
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
    contactsSection(c),
  );
}

/* ---------- new case: Admission types, the PATIENT authorises (ADR 0010, PROVISIONAL) ---------- */

const blankContact = () => ({ name: '', knownAs: '', prefix: '+34', phone: '', language: 'es' });
const newAdm = () => ({
  step: 'form',
  firstName: '',
  lastInitial: '',
  contacts: [blankContact()],
  busy: false,
  result: null,
});
const digits = (v) => v.replace(/\D/g, '');
const fullPhone = (c) => '+' + digits(c.prefix) + digits(c.phone);
const prettyPhone = (c) =>
  '+' + digits(c.prefix) + ' ' + (digits(c.phone).match(/.{1,3}/g) ?? []).join(' ');
// +34 mobiles start with 6 or 7; a landline would never get the text message.
const looksLandline = (c) => digits(c.prefix) === '34' && !/^[67]/.test(digits(c.phone));
const phoneOk = (c) => /^\+[1-9]\d{7,14}$/.test(fullPhone(c)) && /^\d{1,3}$/.test(digits(c.prefix));
const NAME_RE = /^\p{L}[\p{L}' .-]*$/u;

function admissionProblem(a) {
  if (!/^\p{L}[\p{L}' -]*$/u.test(a.firstName.trim()))
    return 'Falta el nombre de pila del paciente.';
  if (!/^\p{Lu}$/u.test(a.lastInitial.trim().toUpperCase()))
    return 'Falta la inicial del primer apellido.';
  for (const c of a.contacts) {
    if (!NAME_RE.test(c.name.trim())) return 'Cada persona necesita un nombre.';
    if (!phoneOk(c)) return 'Revise el teléfono de ' + (c.name.trim() || 'cada persona') + '.';
  }
  if (new Set(a.contacts.map(fullPhone)).size !== a.contacts.length)
    return 'Hay un teléfono repetido.';
  return '';
}

function bound(label, id, value, onInput, opts = {}) {
  const input = h('input', {
    id,
    type: opts.type ?? 'text',
    autocomplete: 'off',
    maxlength: opts.max ?? 80,
    inputmode: opts.inputmode,
    value,
  });
  input.addEventListener('input', () => onInput(input.value));
  return h('div', {}, h('label', { for: id }, label), input);
}

function admissionForm() {
  const a = state.adm;
  const rerender = () => render();
  return h(
    'form',
    {
      class: 'card',
      onsubmit: (ev) => {
        ev.preventDefault();
        const problem = admissionProblem(a);
        state.error = problem;
        if (!problem) enterPatientStep();
        else render();
      },
    },
    h('h2', {}, 'Nuevo caso'),
    bound('Nombre de pila del paciente', 'adm-first', a.firstName, (v) => (a.firstName = v), {
      max: 40,
    }),
    bound('Inicial del primer apellido', 'adm-initial', a.lastInitial, (v) => (a.lastInitial = v), {
      max: 1,
    }),
    h('h3', {}, 'A quién informar'),
    ...a.contacts.map((c, i) => {
      const n = String(i);
      return h(
        'fieldset',
        { class: 'contact' },
        h('legend', {}, i === 0 ? 'Contacto principal' : 'Otra persona'),
        bound('Nombre', 'adm-name-' + n, c.name, (v) => (c.name = v)),
        h(
          'div',
          { class: 'phone' },
          bound('Prefijo', 'adm-prefix-' + n, c.prefix, (v) => (c.prefix = v), {
            max: 4,
            inputmode: 'tel',
          }),
          bound('Teléfono móvil', 'adm-phone-' + n, c.phone, (v) => (c.phone = v), {
            max: 16,
            type: 'tel',
            inputmode: 'tel',
          }),
        ),
        h('label', { for: 'adm-lang-' + n }, 'Idioma de esa persona'),
        (() => {
          const sel = h(
            'select',
            { id: 'adm-lang-' + n },
            h('option', { value: 'es', selected: c.language === 'es' }, 'Español'),
            h('option', { value: 'en', selected: c.language === 'en' }, 'English'),
          );
          sel.addEventListener('change', () => (c.language = sel.value));
          return sel;
        })(),
        i > 0
          ? h(
              'p',
              {},
              h(
                'button',
                {
                  type: 'button',
                  onclick: () => {
                    a.contacts.splice(i, 1);
                    rerender();
                  },
                },
                'Quitar a esta persona',
              ),
            )
          : null,
      );
    }),
    a.contacts.length < MAX_CONTACTS
      ? h(
          'p',
          {},
          h(
            'button',
            {
              type: 'button',
              onclick: () => {
                a.contacts.push(blankContact());
                rerender();
              },
            },
            'Añadir a otra persona',
          ),
        )
      : null,
    h(
      'p',
      { class: 'muted' },
      'Después entregue la tablet al paciente: es él quien autoriza. No hace falta pedir ningún código.',
    ),
    h('p', {}, h('button', { class: 'primary', type: 'submit' }, 'Entregar la tablet al paciente')),
  );
}

// The tablet goes to the patient: the full snapshot (other people's cases and contacts) is
// dropped from memory and the refresh stops. Only the role and the example notices stay.
function enterPatientStep() {
  const snap = state.snap;
  state.adm.step = 'patient';
  state.adm.examples = snap.catalog.statuses.map((x) => x.label);
  state.snap = {
    role: snap.role,
    cases: [],
    bells: [],
    stale: [],
    alerts: [],
    catalog: snap.catalog,
  };
  state.selected = null;
  stop();
  render();
}

async function leavePatientStep(next) {
  state.adm = next;
  state.error = '';
  await load(false); // full snapshot again, and the refresh restarts
}

// What the patient reads and presses. The wording is a DRAFT for the clinic's DPO.
function patientScreen() {
  const a = state.adm;
  const names = a.contacts.map((c) => c.name.trim());
  const who = names.join(', ');
  const examples = a.examples;
  const knownInputs = a.contacts.map((c, i) => {
    const id = 'adm-known-' + String(i);
    const input = h('input', {
      id,
      type: 'text',
      autocomplete: 'off',
      maxlength: 80,
      value: c.knownAs || a.firstName.trim(),
    });
    input.addEventListener('input', () => (c.knownAs = input.value));
    return h('div', {}, h('label', { for: id }, c.name.trim() + ' le conoce como:'), input);
  });
  return h(
    'section',
    { class: 'card patient' },
    h('h2', {}, '¿A quién quiere que informemos sobre la secuencia de su procedimiento?'),
    h(
      'p',
      {},
      'Le daremos una orientación general de por dónde va, sin información médica específica.',
    ),
    h(
      'details',
      {},
      h('summary', {}, 'Ver ejemplos'),
      h('p', {}, 'Su contacto verá su nombre de pila y avisos como estos:'),
      h(
        'ul',
        {},
        examples.map((l) => h('li', {}, '«' + l + '»')),
      ),
      h(
        'p',
        {},
        'No verá diagnósticos, resultados ni cómo ha ido la intervención. Eso solo se lo explica el profesional responsable.',
      ),
    ),
    h(
      'ul',
      { class: 'chosen' },
      a.contacts.map((c) => {
        const risky = looksLandline(c);
        return h(
          'li',
          {},
          h('strong', {}, c.name.trim()),
          ' · ',
          h('span', { class: 'bignum' }, prettyPhone(c)),
          h(
            'button',
            {
              type: 'button',
              disabled: a.busy,
              onclick: () => {
                a.contacts.splice(a.contacts.indexOf(c), 1);
                if (a.contacts.length === 0) void leavePatientStep(null);
                else render();
              },
            },
            'No informar a ' + c.name.trim(),
          ),
          risky
            ? h(
                'div',
                { class: 'notice' },
                'Este número parece un fijo: no recibiría el SMS. Compruébelo.',
              )
            : null,
        );
      }),
    ),
    ...knownInputs,
    h(
      'p',
      { class: 'muted' },
      'Es voluntario y no afecta a su atención. Mientras el caso siga abierto, puede retirarlo pidiéndoselo al personal de Admisión o del mostrador, que lo hace al momento; cuando el caso se cierra, el acceso caduca solo. No se borrará lo que esa persona ya haya visto.',
    ),
    h(
      'p',
      { class: 'actions' },
      h(
        'button',
        {
          class: 'primary',
          type: 'button',
          disabled: a.busy,
          onclick: () => void authorise(),
        },
        a.busy ? 'Un momento…' : 'Autorizo a informar a ' + who,
      ),
      h(
        'button',
        {
          type: 'button',
          disabled: a.busy,
          onclick: () => {
            a.step = 'form';
            void leavePatientStep(a);
          },
        },
        'Corregir datos',
      ),
      h(
        'button',
        {
          type: 'button',
          disabled: a.busy,
          onclick: () => void leavePatientStep(null), // nothing is saved and nobody is told
        },
        'No informar a nadie',
      ),
    ),
  );
}

async function authorise() {
  const a = state.adm;
  a.busy = true;
  state.error = '';
  render();
  try {
    const first = a.firstName.trim().toLowerCase();
    a.result = await api('POST', '/api/staff/cases', {
      firstName: a.firstName.trim(),
      lastInitial: a.lastInitial.trim().toUpperCase(),
      authorization: { grantedBy: 'Paciente', textVersion: AUTH_TEXT_VERSION, channel: 'tablet' },
      contacts: a.contacts.map((c, i) => {
        const known = c.knownAs.trim();
        return {
          phone: fullPhone(c),
          role: i === 0 ? 'primary' : 'secondary',
          language: c.language,
          name: c.name.trim(),
          ...(known && known.toLowerCase() !== first ? { knownAs: known } : {}),
        };
      }),
    });
    state.channel = a.result.channel ?? state.channel;
    a.step = 'done';
    state.selected = a.result.caseId;
  } catch (e) {
    state.error = say(e);
  }
  a.busy = false;
  if (a.step === 'patient')
    render(); // it failed: stay on the patient's screen, with the error
  else await load(false);
}

async function resend(contactId) {
  try {
    const r = await api('POST', `/api/staff/contacts/${contactId}/invite`, {});
    state.resend[contactId] = r.result;
    state.channel = r.channel ?? state.channel;
  } catch (e) {
    state.resend[contactId] = 'failed';
    state.error = say(e);
  }
  await load(false);
}

function doneScreen() {
  const a = state.adm;
  return h(
    'section',
    { class: 'card done-banner', role: 'status' },
    h('h2', {}, 'Autorizado · caso ' + a.result.publicCode),
    h(
      'p',
      {},
      (state.channel === 'fake'
        ? 'SIMULACIÓN (prototipo): no se ha enviado ningún SMS real. '
        : '') +
        'Cada persona recibe un SMS neutro con un enlace. Su móvil queda vinculado cuando abre el enlace y escribe el nombre de pila del paciente.',
    ),
    h(
      'ul',
      {},
      a.contacts.map((c, i) => {
        const id = a.result.contacts[i]?.contactId;
        const sent = a.result.invites.find((x) => x.contactId === id)?.result;
        const now = state.resend[id] ?? sent;
        return h(
          'li',
          {},
          c.name.trim() + ': ',
          now === 'sent'
            ? state.channel === 'fake'
              ? 'enlace simulado (no enviado).'
              : 'enlace enviado.'
            : 'no se pudo enviar el enlace. ',
          now === 'sent'
            ? null
            : h('button', { type: 'button', onclick: () => void resend(id) }, 'Reintentar'),
        );
      }),
    ),
    h(
      'p',
      {},
      h(
        'button',
        {
          class: 'primary',
          type: 'button',
          onclick: () => {
            state.adm = null;
            render();
          },
        },
        'Terminar',
      ),
    ),
  );
}

function newCaseForm() {
  if (!['admission', 'clinic_admin'].includes(state.snap.role)) return null;
  if (!state.adm || state.adm.step === 'done') {
    return h(
      'section',
      { class: 'card' },
      h('h2', {}, 'Nuevo caso'),
      h(
        'p',
        {},
        h(
          'button',
          {
            class: 'primary',
            type: 'button',
            onclick: () => {
              state.adm = newAdm();
              state.error = '';
              render();
            },
          },
          'Empezar',
        ),
      ),
    );
  }
  if (state.adm.step === 'patient') return patientScreen();
  return admissionForm();
}

const CONTACT_STATUS = {
  linked: 'vinculado',
  unopened: 'enlace sin abrir: compruebe el número con el paciente',
  declined: 'no quiere recibir avisos; se respeta su decisión',
  blocked: 'enlace bloqueado tras tres nombres erróneos',
  expired: 'el enlace caducó sin abrirse',
  not_sent: 'sin enlace',
};

// The patient asks to stop informing someone: access ends at once. Two presses, so a slip
// of the finger does not cut a companion off.
function withdrawButton(ct) {
  const confirming = state.withdrawing === ct.contactId;
  return h(
    'button',
    {
      type: 'button',
      onclick: async () => {
        if (!confirming) {
          state.withdrawing = ct.contactId;
          render();
          return;
        }
        state.withdrawing = null;
        try {
          await api('POST', `/api/staff/contacts/${ct.contactId}/remove`, {});
        } catch (e) {
          state.error = say(e);
        }
        await load(false);
      },
    },
    confirming ? 'Confirmar: dejar de informar a ' + (ct.name ?? 'esta persona') : 'Retirar',
  );
}

function contactsSection(c) {
  const canInvite = ['admission', 'clinic_admin'].includes(state.snap.role);
  const canWithdraw = ['admission', 'desk', 'clinic_admin'].includes(state.snap.role);
  if (!c.contacts.length) return null;
  return h(
    'div',
    { class: 'contacts-block' },
    h('h3', {}, 'Acompañantes'),
    h(
      'ul',
      { class: 'contacts' },
      c.contacts.map((ct) =>
        h(
          'li',
          { class: 'contact-row' },
          h(
            'div',
            { class: 'who' },
            h('strong', {}, ct.name ?? 'Sin nombre'),
            h('span', { class: 'muted' }, ct.role === 'primary' ? ' · principal' : ' · secundario'),
            h(
              'div',
              { class: 'muted' },
              CONTACT_STATUS[ct.status] +
                (state.resend[ct.contactId] === 'failed' ? ' · el último envío falló' : ''),
            ),
          ),
          h(
            'div',
            { class: 'row-actions' },
            canInvite && ct.status !== 'linked' && ct.status !== 'declined'
              ? h(
                  'button',
                  { type: 'button', onclick: () => void resend(ct.contactId) },
                  ct.status === 'not_sent' ? 'Enviar enlace' : 'Enviar enlace nuevo',
                )
              : null,
            canWithdraw ? withdrawButton(ct) : null,
          ),
        ),
      ),
    ),
  );
}

function alertsNotice() {
  const { alerts } = state.snap;
  return alerts.map((al) =>
    h(
      'div',
      { class: 'notice', role: 'alert' },
      `${al.contactName ?? 'Un contacto'} (caso ${al.publicCode}): ` +
        (al.kind === 'declined'
          ? 'no quiere recibir avisos. Dígaselo al paciente.'
          : 'no acertó el nombre del paciente tres veces y el enlace se anuló. Revise el número con el paciente y envíe un enlace nuevo.'),
      ' ',
      h(
        'button',
        {
          type: 'button',
          onclick: async () => {
            await api('POST', `/api/staff/alerts/${al.alertId}/seen`, {}).catch(() => {});
            await load(false);
          },
        },
        'Entendido',
      ),
    ),
  );
}

function mainView() {
  const { stale, bells } = state.snap;
  // The tablet is in the patient's hands: nothing about other people's cases is on screen.
  if (state.adm?.step === 'patient') return [h('div', { class: 'patient-only' }, patientScreen())];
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
    ...alertsNotice(),
    stale.length
      ? h(
          'div',
          { class: 'notice' },
          'Sin avisos hace tiempo: ' +
            stale.map((s) => `${s.publicCode} (${s.minutesSince} min)`).join(', ') +
            '. Es un recordatorio solo para el personal.',
        )
      : null,
    state.adm?.step === 'done' ? doneScreen() : null,
    h('div', { class: 'grid' }, h('div', {}, caseList(), newCaseForm()), casePanel()),
  ];
}

function render() {
  state.pendingRender = false;
  const parts = [
    state.error ? h('div', { class: 'error', role: 'alert' }, state.error) : null,
    ...(state.snap ? mainView() : [h('h1', {}, 'WardBell · Consola del personal'), ...authView()]),
  ].filter((x) => x !== null && x !== undefined);
  app.replaceChildren(...parts);
}

app.addEventListener('focusout', () => {
  setTimeout(() => {
    if (state.pendingRender && !typing()) render();
  }, 0);
});

render();
void load(false);
