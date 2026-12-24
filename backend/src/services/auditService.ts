import { randomUUID } from 'node:crypto';
import { computeAuditHash, GENESIS_HASH, type AuditEntryInput } from '../lib/audit.js';
import type { AuditAppendInput, AuditRepo } from '../repositories/interfaces.js';
import type { AuditRow } from '../types/domain.js';

export interface AuditService {
  append(input: AuditAppendInput): Promise<AuditRow>;
  verify(): Promise<{ ok: boolean; checked: number; brokenSeq: string | null }>;
}

export function makeAuditService(repo: AuditRepo): AuditService {
  return {
    async append(input) {
      return repo.append(input, (seq, prevHash, createdAt) => {
        const entry: AuditEntryInput = {
          seq,
          actorId: input.actorId,
          action: input.action,
          entity: input.entity,
          entityId: input.entityId,
          rtId: input.rtId,
          payload: input.payload,
          createdAt,
        };
        return { id: randomUUID(), hash: computeAuditHash(prevHash, entry) };
      });
    },

    async verify() {
      const PAGE = 1000;
      let afterSeq = 0n;
      let expectedPrev = GENESIS_HASH;
      let checked = 0;
      for (;;) {
        const rows = await repo.listOrdered(afterSeq, PAGE);
        if (rows.length === 0) break;
        for (const row of rows) {
          const entry: AuditEntryInput = {
            seq: row.seq,
            actorId: row.actorId,
            action: row.action,
            entity: row.entity,
            entityId: row.entityId,
            rtId: row.rtId,
            payload: row.payload,
            createdAt: row.createdAt,
          };
          if (row.prevHash !== expectedPrev || computeAuditHash(row.prevHash, entry) !== row.hash) {
            return { ok: false, checked, brokenSeq: row.seq.toString() };
          }
          expectedPrev = row.hash;
          afterSeq = row.seq;
          checked++;
        }
        if (rows.length < PAGE) break;
      }
      return { ok: true, checked, brokenSeq: null };
    },
  };
}
