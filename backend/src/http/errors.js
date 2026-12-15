// Errors that carry the HTTP status of the response. Services throw them, the
// error handler of app.js turns them into { error: message } with that status.

export class HttpError extends Error {
  /**
   * @param {number} status HTTP status code
   * @param {string} message sent to the client as { error: message }
   */
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

export const badRequest = (message) => new HttpError(400, message);
export const unauthorized = (message) => new HttpError(401, message);
export const forbidden = (message) => new HttpError(403, message);
export const notFound = (message) => new HttpError(404, message);
export const conflict = (message) => new HttpError(409, message);
