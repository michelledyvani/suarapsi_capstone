import type { NextFunction, Request, RequestHandler, Response } from 'express';

/** Bungkus handler async agar error-nya diteruskan ke global error handler. */
export function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>,
): RequestHandler {
  return (req, res, next) => {
    fn(req, res, next).catch(next);
  };
}
