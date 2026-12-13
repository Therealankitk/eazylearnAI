export class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.statusCode = statusCode;
    if (details) this.details = details;
  }
}

export const notFound = (what = 'Resource') => new AppError(`${what} not found`, 404);
