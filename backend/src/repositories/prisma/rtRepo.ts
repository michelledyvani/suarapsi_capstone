import { PrismaClient } from '@prisma/client';
import type { RtRepo } from '../interfaces.js';

export function createRtRepo(prisma: PrismaClient): RtRepo {
  return {
    async findByJoinCode(code) {
      const rt = await prisma.rT.findUnique({
        where: { joinCode: code },
        select: { id: true, number: true, name: true },
      });
      return rt ?? null;
    },
    async findById(id) {
      const rt = await prisma.rT.findUnique({
        where: { id },
        select: { id: true, number: true, name: true },
      });
      return rt ?? null;
    },
  };
}
