// DEMO ONLY: shows the demo accounts and the simulated messages. No storage, no innerHTML.
const el = (tag, props = {}, ...kids) => {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) n.setAttribute(k, v);
  for (const k of kids) n.append(k);
  return n;
};

async function info() {
  const res = await fetch('/demo/api/info', { credentials: 'same-origin' });
  const data = await res.json();
  document.getElementById('pw').textContent = data.password;
  const list = document.getElementById('users');
  list.replaceChildren(
    ...data.users.map((u) => el('li', {}, el('code', {}, u.username), ` · ${u.name} (${u.role})`)),
  );
}

async function messages() {
  const res = await fetch('/demo/api/messages', { credentials: 'same-origin' });
  const data = await res.json();
  const list = document.getElementById('messages');
  if (data.messages.length === 0) {
    list.replaceChildren(el('li', {}, 'Todavía no hay mensajes.'));
    return;
  }
  list.replaceChildren(
    ...data.messages.map((m) => {
      const time = new Date(m.at).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      });
      return el(
        'li',
        { class: 'sms' },
        el('span', { class: 'meta' }, `${time} · para ${m.to} · SIMULADO`),
        el('span', {}, m.text),
        el('a', { href: m.link }, 'Abrir el enlace'),
      );
    }),
  );
}

void info();
void messages();
setInterval(() => void messages(), 4000);
