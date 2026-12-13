import env from '../config/env.js';
import { AppError } from '../utils/appError.js';

const errorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);

  let statusCode = err.statusCode || err.status || 500;
  let message = err.message || 'Server Error';

  if (err.name === 'CastError') {
    message = 'Resource not found';
    statusCode = 404;
  }

  if (err.code === 11000) {
    const field = Object.keys(err.keyValue || err.keyPattern || {})[0] || 'Value';
    message = field === 'name' ? 'A folder with this name already exists' : `${field.charAt(0).toUpperCase()}${field.slice(1)} already exists`;
    statusCode = 409;
  }

  if (err.name === 'ValidationError') {
    message = Object.values(err.errors).map((val) => val.message).join(', ');
    statusCode = 400;
  }

  if (err.name === 'MulterError') {
    statusCode = 400;
    message =
      err.code === 'LIMIT_FILE_SIZE'
        ? `File is too large. The maximum size is ${env.maxFileSizeMb}MB.`
        : err.code === 'LIMIT_UNEXPECTED_FILE'
          ? 'Unexpected file field. Upload a single file in the "file" field.'
          : err.message;
  }

  if (err.type === 'entity.too.large') {
    statusCode = 413;
    message = 'Request body too large';
  }

  if (statusCode >= 500) {
    console.error('[error]', req.method, req.originalUrl, err);
    // Messages we wrote ourselves (AppError) are safe to show; hide anything unexpected.
    if (env.isProduction && !(err instanceof AppError)) message = 'Something went wrong on our side. Please try again.';
  }

  res.status(statusCode).json({
    success: false,
    error: message,
    statusCode,
    ...(err.details && { details: err.details }),
    ...(!env.isProduction && statusCode >= 500 && { stack: err.stack }),
  });
};

export default errorHandler;
