// An error whose message is safe to show to the user.
// Normal errors (bugs) are hidden behind a generic message instead.
export class AppError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
    this.expose = true;
  }
}