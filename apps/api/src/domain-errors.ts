/** Expected business-rule failures. Mapped to 4xx without internal detail. */
export class DomainError extends Error {
  constructor(
    readonly code:
      | 'not_found'
      | 'forbidden'
      | 'invalid_input'
      | 'conflict'
      | 'no_authorization'
      | 'unauthenticated'
      | 'undo_window_closed'
      | 'busy',
    message?: string,
  ) {
    super(message ?? code);
    this.name = 'DomainError';
  }
}
