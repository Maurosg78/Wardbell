import type { Notifier, OutboundMessage } from '../notify/notifier.js';

/**
 * DEMO ONLY. Nothing leaves the process: each "SMS" is kept in memory and shown on the
 * demo page, so a person can play staff, patient and companion without a real phone.
 */
export type DemoMessage = Readonly<{
  at: string;
  to: string;
  text: string;
  link: string;
}>;

export class DemoNotifier implements Notifier {
  readonly channel = 'fake' as const;
  readonly #messages: DemoMessage[] = [];

  send(msg: OutboundMessage): Promise<{ providerRef: string }> {
    this.#messages.unshift({
      at: new Date().toISOString(),
      to: msg.to,
      text: msg.text,
      link: msg.link,
    });
    this.#messages.length = Math.min(this.#messages.length, 50);
    return Promise.resolve({ providerRef: `demo-${String(Date.now())}` });
  }

  list(): readonly DemoMessage[] {
    return this.#messages;
  }
}
