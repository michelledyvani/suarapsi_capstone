import type { Request, Response } from 'express';
import { pageSchema, createEventSchema, rsvpSchema, checkInSchema, manualCheckInSchema } from '../validation/stage5.schemas.js';
import type { Services } from '../services/index.js';

export function makeEventController(services: Services) {
  const e = services.event;
  return {
    async list(req: Request, res: Response) {
      const { page, pageSize } = pageSchema.parse(req.query);
      res.json(await e.list(req.user!, page, pageSize));
    },
    async detail(req: Request, res: Response) {
      res.json(await e.detail(req.user!, req.params.id!));
    },
    async create(req: Request, res: Response) {
      const d = createEventSchema.parse(req.body);
      res.status(201).json(await e.create(req.user!, d));
    },
    async rsvp(req: Request, res: Response) {
      const d = rsvpSchema.parse(req.body);
      res.json(await e.rsvp(req.user!, req.params.id!, d.status, d.guests));
    },
    async qrToken(req: Request, res: Response) {
      res.json(await e.qrToken(req.user!, req.params.id!));
    },
    async checkInQr(req: Request, res: Response) {
      const { token } = checkInSchema.parse(req.body);
      res.json(await e.checkInQr(req.user!, req.params.id!, token));
    },
    async manualCheckIn(req: Request, res: Response) {
      const { userId } = manualCheckInSchema.parse(req.body);
      res.json(await e.manualCheckIn(req.user!, req.params.id!, userId));
    },
    async attendance(req: Request, res: Response) {
      const { page, pageSize } = pageSchema.parse(req.query);
      res.json(await e.attendance(req.user!, req.params.id!, page, pageSize));
    },
  };
}
