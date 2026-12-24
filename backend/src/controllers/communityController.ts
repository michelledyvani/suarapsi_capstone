import type { Request, Response } from 'express';
import { resolveUploadPath } from '../lib/storage.js';
import {
  pageSchema, meetingSearchSchema, createComplaintSchema, complaintListSchema,
  complaintStatusSchema, requestLetterSchema,
} from '../validation/stage5.schemas.js';
import type { Services } from '../services/index.js';

export function makeCommunityController(services: Services) {
  const c = services.community;
  return {
    // arsip rapat
    async searchMeetings(req: Request, res: Response) {
      const q = meetingSearchSchema.parse(req.query);
      res.json(await c.searchMeetings(req.user!, q.q, q.page, q.pageSize));
    },
    async meetingAttachment(req: Request, res: Response) {
      const { path } = await c.meetingAttachment(req.user!, req.params.id!);
      res.sendFile(resolveUploadPath(path), (err) => {
        if (err && !res.headersSent) res.status(404).json({ error: { code: 'TIDAK_DITEMUKAN', message: 'Lampiran tidak ditemukan.' } });
      });
    },
    // aduan
    async createComplaint(req: Request, res: Response) {
      const d = createComplaintSchema.parse(req.body);
      res.status(201).json(await c.createComplaint(req.user!, d));
    },
    async listComplaints(req: Request, res: Response) {
      const q = complaintListSchema.parse(req.query);
      res.json(await c.listComplaints(req.user!, q.category, q.page, q.pageSize));
    },
    async upvote(req: Request, res: Response) {
      res.json(await c.upvote(req.user!, req.params.id!));
    },
    async setStatus(req: Request, res: Response) {
      const { status } = complaintStatusSchema.parse(req.body);
      res.json(await c.setComplaintStatus(req.user!, req.params.id!, status));
    },
    // surat
    async requestLetter(req: Request, res: Response) {
      const d = requestLetterSchema.parse(req.body);
      res.status(201).json(await c.requestLetter(req.user!, d));
    },
    async listMyLetters(req: Request, res: Response) {
      const { page, pageSize } = pageSchema.parse(req.query);
      res.json(await c.listMyLetters(req.user!, page, pageSize));
    },
    async approveLetter(req: Request, res: Response) {
      res.json(await c.approveLetter(req.user!, req.params.id!));
    },
    async rejectLetter(req: Request, res: Response) {
      res.json(await c.rejectLetter(req.user!, req.params.id!));
    },
    async letterPdf(req: Request, res: Response) {
      const f = await c.letterPdf(req.user!, req.params.id!);
      res.setHeader('Content-Type', 'application/pdf');
      res.setHeader('Content-Disposition', `attachment; filename="${f.filename}"`);
      res.setHeader('X-Checksum-SHA256', f.checksum);
      res.send(f.buffer);
    },
    // publik
    async verifyLetter(req: Request, res: Response) {
      const result = await c.verifyLetter(req.params.code!) as { valid: boolean };
      res.status(result.valid ? 200 : 404).json(result);
    },
    async transparency(_req: Request, res: Response) {
      res.json(await c.transparency());
    },
  };
}
