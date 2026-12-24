/**
 * Outbound channel port (F-04, RT-02, RT-13). Messages are a fixed neutral text
 * plus a generic link with no token (TECHNICAL_FRAMEWORK_ES §6.3): no name,
 * clinic, procedure or status ever leaves WardBell through a channel.
 *
 * PROVISIONAL: real WhatsApp/SMS adapters are chosen after the legal and
 * security review (D-022). Only `FakeNotifier` exists in the prototype.
 */
export type Language = 'es' | 'en';

export const NEUTRAL_TEXT: Readonly<Record<Language, string>> = Object.freeze({
  es: 'WardBell: tiene un aviso nuevo.',
  en: 'WardBell: you have a new update.',
});

/**
 * First message to a contact the patient named (ADR 0010). Still neutral: no name of the
 * patient, clinic or procedure, so a wrong number learns nothing and a locked screen shows
 * nothing sensitive. The link carries the one-use token in its fragment.
 */
export const INVITE_TEXT: Readonly<Record<Language, string>> = Object.freeze({
  es: 'WardBell: tiene una invitación para recibir avisos. Ábrala aquí:',
  en: 'WardBell: you have an invitation to receive updates. Open it here:',
});

export type OutboundMessage = Readonly<{
  to: string;
  language: Language;
  text: string;
  link: string;
}>;

export interface Notifier {
  readonly channel: 'fake' | 'sms' | 'whatsapp';
  send(msg: OutboundMessage): Promise<{ providerRef: string }>;
}

export function neutralMessage(
  to: string,
  language: Language,
  publicBaseUrl: string,
): OutboundMessage {
  return Object.freeze({
    to,
    language,
    text: language === 'en' ? NEUTRAL_TEXT.en : NEUTRAL_TEXT.es,
    link: new URL('/c', publicBaseUrl).toString(),
  });
}

/** In-memory notifier for tests and local development. */
export class FakeNotifier implements Notifier {
  readonly channel = 'fake' as const;
  readonly sent: OutboundMessage[] = [];

  send(msg: OutboundMessage): Promise<{ providerRef: string }> {
    this.sent.push(msg);
    return Promise.resolve({ providerRef: `fake-${String(this.sent.length)}` });
  }
}
