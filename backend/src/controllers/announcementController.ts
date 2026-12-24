import type { Request, Response } from 'express';
import { pageSchema, createAnnouncementSchema } from '../validation/stage5.schemas.js';
import type { Services } from '../services/index.js';

export function makeAnnouncementController(services: Services) {
  const an = services.announcement;
  return {
    async list(req: Request, res: Response) {
      const { page, pageSize } = pageSchema.parse(req.query);
      res.json(await an.list(req.user!, page, pageSize));
    },
    async create(req: Request, res: Response) {
      const d = createAnnouncementSchema.parse(req.body);
      res.status(201).json(await an.create(req.user!, d));
    },
    async markRead(req: Request, res: Response) {
      res.json(await an.markRead(req.user!, req.params.id!));
    },
    async unread(req: Request, res: Response) {
      res.json(await an.unread(req.user!));
    },
    /**
     * SSE pakai fetch-stream + header Authorization (requireAuth sudah memvalidasi),
     * tanpa token di URL. Sambung ulang ditangani klien setelah token diperbarui.
     */
    stream(req: Request, res: Response) {
      res.setHeader('Content-Type', 'text/event-stream');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.setHeader('X-Accel-Buffering', 'no');
      res.write(': tersambung\n\n');
      const rtId = req.user!.rtId;
      const unsub = rtId
        ? an.subscribe(rtId, (a) => res.write(`event: pengumuman\ndata: ${JSON.stringify({ id: a.id, level: a.level, title: a.title })}\n\n`))
        : () => {};
      const ping = setInterval(() => res.write(': ping\n\n'), 25_000);
      req.on('close', () => { clearInterval(ping); unsub(); res.end(); });
    },
  };
}
