// Companion web app (PROVISIONAL, ADR 0009). Vanilla JS, no dependencies, no inline
// script, and no HTML is ever built from data: every value goes in via textContent.
// The claim token comes in the URL fragment (never sent to the server) and is removed
// from the address bar at once. The device key is non-extractable (WebCrypto).
const app = document.getElementById('app');
const live = document.getElementById('live'); // the ONLY live region: new updates, nothing else
const IS_CLAIM = location.pathname === '/c/claim';
const REFRESH_MS = 20000;
const POLL_MS = 8000; // the claim endpoints share a strict per-address limit
const TOKEN_RE = /^[A-Za-z0-9_-]{43}$/;

const T = {
  es: {
    brand: 'WardBell',
    invalid: 'Este enlace no es válido. Pida a la persona de admisión que se lo vuelva a dar.',
    inviteTitle: 'Invitación para recibir avisos',
    inviteIntro:
      'una persona le ha designado para seguir por SMS su procedimiento actual. ¿Quiere recibir los mensajes?',
    inviteNotice:
      'Recibirá avisos de la clínica sobre dónde está esa persona en su atención. Aun siendo avisos sencillos, revelan que recibe atención sanitaria: trátelos con discreción. Para cualquier tema clínico, hable siempre con el equipo.',
    nameLabel: 'Nombre de pila de la persona a la que acompaña',
    yes: 'Sí, quiero recibirlos',
    no: 'No',
    mismatch: 'No coincide. Pruebe con el nombre por el que le conoce.',
    attemptsLeft: 'Intentos que le quedan:',
    blocked: 'Este enlace ya no sirve. Acérquese al mostrador de la clínica.',
    declined: 'Hecho. No recibirá avisos y este enlace ya no funciona.',
    claimTitle: 'Avisos de la clínica',
    claimIntro:
      'Recibirá avisos sobre dónde está la persona a la que acompaña, por ejemplo «en quirófano» o «en recuperación». Son avisos sencillos, sin diagnósticos, pero revelan que esa persona recibe atención sanitaria: trátelos con discreción. Para cualquier tema clínico, hable siempre con el equipo.',
    claimData:
      'Se guardará en este teléfono una clave para reconocerlo. Los avisos dejan de estar disponibles unas horas después del alta.',
    accept: 'He leído esto y quiero recibir los avisos en este teléfono.',
    start: 'Empezar',
    working: 'Un momento…',
    pendingTitle: 'Falta un paso',
    pendingText: 'Enséñele este código a la persona de admisión para que apruebe este teléfono:',
    waiting: 'Esperando la aprobación…',
    closed: 'Este código ha caducado. Pida uno nuevo en admisión.',
    error: 'No se pudo completar. Inténtelo de nuevo en unos segundos.',
    retry: 'Reintentar',
    loadFailed: 'No se pudieron cargar los avisos. Compruebe la conexión e inténtelo de nuevo.',
    offline: 'No se pudo actualizar. Se muestra lo último recibido a las',
    ringFailed:
      'No pudimos confirmar que el aviso haya llegado al equipo. Compruebe aquí abajo si figura como enviado; si no, o si es urgente, acérquese al mostrador antes de reintentar.',
    newUpdate: 'Nuevo aviso',
    busy: 'Hay muchas peticiones. Espere un minuto.',
    noAccess: 'Este enlace ya no está activo. Si lo necesita, pida un código nuevo en admisión.',
    updatesFor: 'Avisos para',
    caseWord: 'Caso',
    none: 'Todavía no hay avisos. Aparecerán aquí en cuanto el equipo envíe el primero.',
    lastAt: 'Último aviso a las',
    place: 'Lugar',
    delay: 'Retraso',
    goNow: 'Puede acercarse ahora',
    earlier: 'Anteriores',
    note: 'Esto no sustituye a hablar con el equipo. Para noticias o dudas sobre la persona a la que acompaña, acérquese al mostrador o llame al',
    bellTitle: 'Necesito que me atiendan',
    bellHelp:
      'Avisa al equipo de forma silenciosa. Contestarán en cuanto puedan: depende de la capacidad del equipo en ese momento.',
    bellButton: 'Avisar al equipo',
    bellPending: 'Aviso enviado a las',
    bellPending2: 'El aviso sigue pendiente. Aún no hay respuesta del equipo.',
    bellAnswered: 'El equipo ha contestado. Podrá volver a avisar a las',
    bellCooldown: 'Podrá volver a avisar a las',
  },
  en: {
    brand: 'WardBell',
    invalid: 'This link is not valid. Ask the admissions desk to give it to you again.',
    inviteTitle: 'Invitation to receive updates',
    inviteIntro:
      'a person has named you to follow their current procedure by SMS. Do you want to receive the messages?',
    inviteNotice:
      'You will receive updates from the clinic about where that person is. They are simple notices, but they reveal that the person is receiving healthcare: please treat them discreetly. For anything clinical, always talk to the team.',
    nameLabel: 'First name of the person you are with',
    yes: 'Yes, I want to receive them',
    no: 'No',
    mismatch: 'That does not match. Try the name they are known by.',
    attemptsLeft: 'Attempts left:',
    blocked: 'This link no longer works. Please come to the clinic desk.',
    declined: 'Done. You will not receive updates and this link no longer works.',
    claimTitle: 'Updates from the clinic',
    claimIntro:
      'You will get updates about where the person you are with is, for example “in the operating room” or “in recovery”. They are simple notices with no diagnoses, but they reveal that the person is receiving healthcare: please treat them discreetly. For anything clinical, always talk to the team.',
    claimData:
      'A key to recognise this phone will be stored on it. Updates stop being available a few hours after discharge.',
    accept: 'I have read this and want to receive updates on this phone.',
    start: 'Start',
    working: 'One moment…',
    pendingTitle: 'One more step',
    pendingText: 'Show this code to the admissions desk so they can approve this phone:',
    waiting: 'Waiting for approval…',
    closed: 'This code has expired. Ask for a new one at admissions.',
    error: 'It could not be completed. Please try again in a few seconds.',
    retry: 'Try again',
    loadFailed: 'The updates could not be loaded. Check your connection and try again.',
    offline: 'Could not refresh. Showing the last update received at',
    ringFailed:
      'We could not confirm that the alert reached the team. Check below whether it shows as sent; if not, or if it is urgent, come to the desk before trying again.',
    newUpdate: 'New update',
    busy: 'Too many requests. Please wait a minute.',
    noAccess: 'This link is no longer active. If you need it, ask admissions for a new code.',
    updatesFor: 'Updates for',
    caseWord: 'Case',
    none: 'No updates yet. They will appear here as soon as the team sends the first one.',
    lastAt: 'Last update at',
    place: 'Place',
    delay: 'Delay',
    goNow: 'You can go there now',
    earlier: 'Earlier',
    note: 'This does not replace talking to the team. For news or questions about the person you are with, come to the desk or call',
    bellTitle: 'I need someone to attend to me',
    bellHelp:
      'It alerts the team silently. They will answer as soon as they can: it depends on the team’s capacity at that moment.',
    bellButton: 'Alert the team',
    bellPending: 'Alert sent at',
    bellPending2: 'The alert is still pending. There is no answer from the team yet.',
    bellAnswered: 'The team has answered. You can alert them again at',
    bellCooldown: 'You can alert them again at',
  },
};

let lang = (navigator.language || 'es').toLowerCase().startsWith('en') ? 'en' : 'es';
const t = (k) => T[lang][k];
const state = {
  view: 'loading',
  timeline: null,
  error: '',
  code: '',
  busy: false,
  stale: false, // the last refresh failed; the screen shows the previous data
  fetchedAt: null, // when the data on screen was fetched
  actionError: false, // the last alert to the team failed; stays until the next attempt
  clinic: '', // clinic that designated the person (invitation screen)
  kind: null, // 'invite' or 'qr', asked to the server before showing a claim screen
  name: '', // what the person typed as the patient's first name (invitation)
  attemptsLeft: null, // after a wrong name
};
let timer = null;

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

async function api(method, url, body, proof) {
  const res = await fetch(url, {
    method,
    credentials: 'same-origin',
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(proof ? { 'x-wb-proof': proof } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const serverTime = Number(res.headers?.get?.('x-wb-time'));
    throw Object.assign(new Error(data.error ?? 'error'), {
      status: res.status,
      serverTime: Number.isFinite(serverTime) && serverTime > 0 ? serverTime : undefined,
    });
  }
  return { status: res.status, data };
}

const clock = (iso) =>
  new Date(iso).toLocaleTimeString(lang === 'en' ? 'en-GB' : 'es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

function top() {
  const btn = (l, label) =>
    h(
      'button',
      {
        type: 'button',
        'aria-pressed': String(lang === l),
        onclick: () => {
          lang = l;
          if (state.view === 'timeline') void loadTimeline();
          else render();
        },
      },
      label,
    );
  return h(
    'div',
    { class: 'top' },
    h('span', { class: 'brand grad' }, t('brand')),
    h('span', { class: 'langs' }, btn('es', 'ES'), ' ', btn('en', 'EN')),
  );
}

/* ---------- claim (QR or invitation link) ---------- */

const DB = 'wardbell-device';
function saveKey(pair) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('keys', 'readwrite');
      tx.objectStore('keys').put(pair, 'device');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    };
  });
}

function loadKey() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore('keys');
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const get = open.result.transaction('keys', 'readonly').objectStore('keys').get('device');
      get.onsuccess = () => resolve(get.result ?? null);
      get.onerror = () => reject(get.error);
    };
  });
}

// Proof of possession (ADR 0011): the cookie is not enough, each request is signed with the
// device key. The server's clock (x-wb-time on a 401) corrects a phone whose clock is off.
let clockOffset = 0;
const b64url = (bytes) =>
  btoa(String.fromCharCode(...new Uint8Array(bytes)))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

async function proofHeader(method, url) {
  const pair = await loadKey();
  if (!pair) return null;
  const seconds = Math.floor(Date.now() / 1000) + clockOffset;
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(16)));
  const text = `wb-proof-v1\n${method.toUpperCase()}\n${url}\n${seconds}\n${nonce}`;
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    pair.privateKey,
    new TextEncoder().encode(text),
  );
  return `v1.${seconds}.${nonce}.${b64url(sig)}`;
}

async function signedApi(method, url, body) {
  try {
    return await api(method, url, body, await proofHeader(method, url));
  } catch (e) {
    if (e.status !== 401 || e.serverTime === undefined) throw e;
    clockOffset = e.serverTime - Math.floor(Date.now() / 1000);
    return api(method, url, body, await proofHeader(method, url)); // once, with the right clock
  }
}

async function newDeviceKey() {
  // Non-extractable: the private part can never leave this browser.
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, false, [
    'sign',
    'verify',
  ]);
  const jwk = await crypto.subtle.exportKey('jwk', pair.publicKey);
  await saveKey(pair);
  return { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y };
}

// Taken once and removed from the address bar and the history entry.
const claimToken = IS_CLAIM ? location.hash.slice(1) : '';
if (IS_CLAIM) history.replaceState(null, '', location.pathname);

const sayError = (e) => (e.status === 429 ? t('busy') : t('error'));

async function startClaim() {
  state.busy = true;
  state.error = '';
  render();
  try {
    const devicePublicKey = await newDeviceKey();
    const { status, data } = await api('POST', '/api/claim/request', {
      token: claimToken,
      devicePublicKey,
      privacyAccepted: true,
      language: lang,
      whatsappOptIn: false,
      ...(state.kind === 'invite' ? { patientName: state.name.trim() } : {}),
    });
    if (status === 200 && data.status === 'linked') {
      location.replace('/c');
      return;
    }
    if (data.status === 'name_mismatch') {
      state.busy = false;
      state.attemptsLeft = data.attemptsLeft;
      render();
      return;
    }
    if (data.status === 'blocked') {
      state.busy = false;
      state.view = 'blocked';
      render();
      return;
    }
    state.view = 'pending';
    state.code = data.shortCode;
    state.busy = false;
    render();
    pollClaim(data.requestSecret);
  } catch (e) {
    state.busy = false;
    state.error = e.status === 404 || e.status === 410 ? t('invalid') : sayError(e);
    render();
  }
}

async function declineInvite() {
  state.busy = true;
  state.error = '';
  render();
  try {
    await api('POST', '/api/claim/decline', { token: claimToken });
    state.view = 'declined';
  } catch (e) {
    state.error = e.status === 404 ? t('invalid') : sayError(e);
    if (e.status === 404) state.view = 'invalid';
  }
  state.busy = false;
  render();
}

// Which screen to show (invitation or QR). POST, so a link preview never consumes anything.
async function loadClaimKind() {
  try {
    const { data } = await api('POST', '/api/claim/info', { token: claimToken });
    state.kind = data.kind;
    state.clinic = data.clinicName ?? '';
    state.view = 'claim';
  } catch (e) {
    if (e.status === 404 || e.status === 410) state.view = 'invalid';
    else {
      state.view = 'claim';
      state.kind = 'qr';
      state.error = sayError(e);
    }
  }
  render();
}

// "Clínica X: una persona le ha designado…"; without a clinic name the sentence starts with a capital.
function inviteIntro() {
  const text = t('inviteIntro');
  return state.clinic ? `${state.clinic}: ${text}` : text.charAt(0).toUpperCase() + text.slice(1);
}

function inviteView() {
  const name = h('input', {
    id: 'pname',
    type: 'text',
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    maxlength: '80',
    value: state.name,
  });
  const yes = h(
    'button',
    { class: 'primary', type: 'button', disabled: state.busy || state.name.trim() === '' },
    state.busy ? t('working') : t('yes'),
  );
  yes.addEventListener('click', () => void startClaim());
  name.addEventListener('input', () => {
    state.name = name.value; // kept for redraws; no redraw while typing
    yes.disabled = state.busy || name.value.trim() === '';
  });
  return [
    state.error ? h('div', { class: 'notice', role: 'alert' }, state.error) : null,
    state.attemptsLeft !== null
      ? h(
          'div',
          { class: 'notice', role: 'alert' },
          t('mismatch') + ' ' + t('attemptsLeft') + ' ' + String(state.attemptsLeft) + '.',
        )
      : null,
    h(
      'div',
      { class: 'card' },
      h('h1', {}, t('inviteTitle')),
      h('p', {}, inviteIntro()),
      h('p', { class: 'muted' }, t('inviteNotice')),
      h('p', { class: 'muted' }, t('claimData')),
      h('label', { for: 'pname' }, t('nameLabel')),
      name,
      h(
        'p',
        { class: 'actions' },
        yes,
        ' ',
        h(
          'button',
          {
            type: 'button',
            disabled: state.busy,
            onclick: () => void declineInvite(),
          },
          t('no'),
        ),
      ),
    ),
  ];
}

function pollClaim(requestSecret) {
  // The secret stays in memory only; a reload asks for a new code.
  timer = setInterval(async () => {
    try {
      const { data } = await api('POST', '/api/claim/poll', { requestSecret });
      if (data.status === 'linked') {
        clearInterval(timer);
        location.replace('/c');
      }
    } catch (e) {
      if (e.status === 410) {
        clearInterval(timer);
        state.view = 'closed';
        render();
      }
    }
  }, POLL_MS);
}

function claimView() {
  if (state.view === 'invalid') {
    return [h('div', { class: 'card' }, t('invalid'))];
  }
  if (state.view === 'pending') {
    return [
      h(
        'div',
        { class: 'card' },
        h('h1', {}, t('pendingTitle')),
        h('p', {}, t('pendingText')),
        h('div', { class: 'code', 'aria-label': state.code.split('').join(' ') }, state.code),
        h('p', { class: 'muted' }, t('waiting')),
      ),
    ];
  }
  if (state.view === 'closed') return [h('div', { class: 'card' }, t('closed'))];
  if (state.view === 'blocked') return [h('div', { class: 'card', role: 'alert' }, t('blocked'))];
  if (state.view === 'declined') return [h('div', { class: 'card' }, t('declined'))];
  if (state.view === 'loading' || state.kind === null) {
    return [h('p', { class: 'muted' }, t('working'))];
  }
  if (state.kind === 'invite') return inviteView();
  const box = h('input', { type: 'checkbox', id: 'ok' });
  const go = h(
    'button',
    {
      class: 'primary',
      type: 'button',
      disabled: true,
      onclick: () => void startClaim(),
    },
    state.busy ? t('working') : t('start'),
  );
  box.addEventListener('change', () => {
    go.disabled = !box.checked || state.busy;
  });
  return [
    state.error ? h('div', { class: 'notice', role: 'alert' }, state.error) : null,
    h(
      'div',
      { class: 'card' },
      h('h1', {}, t('claimTitle')),
      h('p', {}, t('claimIntro')),
      h('p', { class: 'muted' }, t('claimData')),
      h('label', { class: 'check', for: 'ok' }, box, h('span', {}, t('accept'))),
      go,
    ),
  ];
}

/* ---------- timeline ---------- */

// Tells screen readers only what is new: a new update, or the team answering the alert.
function notifyChanges(before, after) {
  if (!before) return;
  const said = [];
  const last = (tl) => tl.entries.at(-1);
  const a = last(after);
  const b = last(before);
  // Compared by time and count, never by label: switching language relabels everything.
  if (a && (!b || a.at !== b.at) && after.entries.length > before.entries.length) {
    said.push(`${t('newUpdate')}: ${a.label}`);
  }
  const was = before.bell?.state;
  const now = after.bell?.state;
  if (now === 'pending' && was !== 'pending') {
    // The button the person pressed is gone after the redraw: say that the alert is registered.
    said.push(`${t('bellPending')} ${clock(after.bell.requestedAt)}. ${t('bellPending2')}`);
  } else if (now === 'answered' && was === 'pending') {
    said.push(`${t('bellAnswered')} ${clock(after.bell.availableAt)}.`);
  }
  if (said.length) announce(said.join(' '));
}

async function loadTimeline() {
  try {
    const { data } = await signedApi('GET', '/api/companion/timeline?lang=' + lang);
    notifyChanges(state.timeline, data);
    state.timeline = data;
    state.view = 'timeline';
    state.stale = false;
    state.fetchedAt = new Date().toISOString();
    if (data.bell && data.bell.state !== 'available') state.actionError = false;
    if (!timer) timer = setInterval(() => void loadTimeline(), REFRESH_MS);
  } catch (e) {
    if (e.status === 401) {
      state.view = 'noaccess';
      if (timer) clearInterval(timer);
      timer = null;
    } else if (state.timeline === null) {
      // First load failed: say so and offer to retry, never an endless "one moment".
      state.view = 'error';
      state.error = e.status === 429 ? t('busy') : t('loadFailed');
    } else {
      state.stale = true; // keep the last data on screen and say it is not fresh
    }
  }
  render();
}

// Rings the bell. A failure is kept on screen until the next attempt; reloading the
// timeline never erases it, so the companion always knows the alert did not go out.
async function ring() {
  state.actionError = false;
  try {
    await signedApi('POST', '/api/companion/bell');
  } catch (e) {
    if (e.status !== 401) state.actionError = true;
  }
  await loadTimeline();
}

function entryLines(e) {
  return [
    e.place ? h('div', {}, h('strong', {}, t('place') + ': '), e.place) : null,
    e.placeInfo && e.placeInfo.directions
      ? h('div', { class: 'muted' }, e.placeInfo.directions)
      : null,
    e.placeInfo && e.placeInfo.purpose ? h('div', { class: 'muted' }, e.placeInfo.purpose) : null,
    e.placeInfo && e.placeInfo.goNow ? h('div', { class: 'go' }, t('goNow')) : null,
    e.delay ? h('div', {}, h('strong', {}, t('delay') + ': '), e.delay) : null,
    e.note ? h('div', { class: 'note' }, e.note) : null,
  ];
}

function bellCard(b) {
  if (!b || b.state === 'off') return null;
  let body;
  if (b.state === 'pending') {
    body = [h('p', {}, `${t('bellPending')} ${clock(b.requestedAt)}. ${t('bellPending2')}`)];
  } else if (b.state === 'answered') {
    body = [h('p', {}, `${t('bellAnswered')} ${clock(b.availableAt)}.`)];
  } else {
    body = [
      h('p', { class: 'muted' }, t('bellHelp')),
      h(
        'button',
        { class: 'primary', type: 'button', onclick: () => void ring() },
        t('bellButton'),
      ),
    ];
  }
  return h('div', { class: 'card' }, h('h2', {}, t('bellTitle')), ...body);
}

function timelineView() {
  const tl = state.timeline;
  const entries = [...tl.entries].reverse();
  const [cur, ...older] = entries;
  return [
    state.actionError
      ? h(
          'div',
          { class: 'notice', role: 'alert' },
          h('p', {}, t('ringFailed')),
          h('button', { type: 'button', onclick: () => void ring() }, t('retry')),
        )
      : null,
    state.stale
      ? h('div', { class: 'notice', role: 'status' }, `${t('offline')} ${clock(state.fetchedAt)}.`)
      : null,
    h(
      'div',
      {},
      h('h1', {}, `${t('updatesFor')} `, h('span', { class: 'grad' }, tl.firstName)),
      h('span', { class: 'pill' }, `${t('caseWord')} ${tl.caseCode}`),
    ),
    h('p', {}),
    cur
      ? h(
          'div',
          { class: 'card now' },
          h('div', { class: 'muted' }, clock(cur.at)),
          h('div', { class: 'label' }, cur.label),
          ...entryLines(cur),
        )
      : h('div', { class: 'card' }, t('none')),
    older.length
      ? h(
          'div',
          { class: 'card' },
          h('h2', {}, t('earlier')),
          h(
            'ul',
            { class: 'history' },
            older.map((e) =>
              h(
                'li',
                {},
                h('span', { class: 'muted' }, clock(e.at) + ' · '),
                e.label,
                ...entryLines(e),
              ),
            ),
          ),
        )
      : null,
    bellCard(tl.bell),
    h(
      'p',
      { class: 'muted' },
      tl.lastUpdateAt ? `${t('lastAt')} ${clock(tl.lastUpdateAt)}. ` : '',
      t('note') + ' ',
      h(
        'a',
        { class: 'call', href: 'tel:' + tl.clinicPhone.replace(/[^+0-9]/g, '') },
        tl.clinicPhone,
      ),
      '.',
    ),
  ];
}

// The page is only redrawn when what it shows has changed. A refresh that brings
// nothing new leaves the DOM alone, so screen readers do not read it all again.
let drawn = '';
function announce(text) {
  live.textContent = '';
  live.textContent = text;
}

function render() {
  const sig = JSON.stringify([lang, { ...state, fetchedAt: state.stale ? state.fetchedAt : null }]);
  if (sig === drawn) return;
  drawn = sig;
  let body;
  if (IS_CLAIM) body = claimView();
  else if (state.view === 'timeline') body = timelineView();
  else if (state.view === 'noaccess') body = [h('div', { class: 'card' }, t('noAccess'))];
  else if (state.view === 'error')
    body = [
      h(
        'div',
        { class: 'card', role: 'alert' },
        h('p', {}, state.error),
        h(
          'button',
          { class: 'primary', type: 'button', onclick: () => void loadTimeline() },
          t('retry'),
        ),
      ),
    ];
  else body = [h('p', { class: 'muted' }, t('working'))];
  app.replaceChildren(top(), ...body.filter((x) => x !== null && x !== undefined));
  document.documentElement.lang = lang;
}

if (IS_CLAIM) {
  if (TOKEN_RE.test(claimToken)) {
    state.view = 'loading';
    render();
    void loadClaimKind();
  } else {
    state.view = 'invalid';
    render();
  }
} else {
  render();
  void loadTimeline();
}
