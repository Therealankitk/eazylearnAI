import { validationResult } from 'express-validator';

const validate = (req, res, next) => {
  const result = validationResult(req);
  if (result.isEmpty()) return next();
  const errors = result.array();
  res.status(400).json({
    success: false,
    error: errors[0].msg,
    details: errors.map((e) => ({ field: e.path, message: e.msg })),
    statusCode: 400,
  });
};

export default validate;
