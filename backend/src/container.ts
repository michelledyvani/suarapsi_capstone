import { prisma } from './lib/prisma.js';
import { buildServices, type Services } from './services/index.js';
import { createUserRepo } from './repositories/prisma/userRepo.js';
import { createRtRepo } from './repositories/prisma/rtRepo.js';
import { createRefreshTokenRepo } from './repositories/prisma/refreshTokenRepo.js';
import { createAuditRepo } from './repositories/prisma/auditRepo.js';
import { createFinanceRepo } from './repositories/prisma/financeRepo.js';
import { createDashboardRepo } from './repositories/prisma/dashboardRepo.js';
import { createAccountRepo } from './repositories/prisma/accountRepo.js';
import { createEventRepo } from './repositories/prisma/eventRepo.js';
import { createAnnouncementRepo } from './repositories/prisma/announcementRepo.js';
import { createMeetingRepo, createComplaintRepo, createLetterRepo, createTransparencyRepo } from './repositories/prisma/communityRepo.js';
import { createDashboardExtraRepo } from './repositories/prisma/dashboardExtraRepo.js';

/** Composition root produksi: repo Prisma -> service. */
export const services: Services = buildServices({
  userRepo: createUserRepo(prisma),
  rtRepo: createRtRepo(prisma),
  refreshRepo: createRefreshTokenRepo(prisma),
  auditRepo: createAuditRepo(prisma),
  financeRepo: createFinanceRepo(prisma),
  dashboardRepo: createDashboardRepo(prisma),
  accountRepo: createAccountRepo(prisma),
  eventRepo: createEventRepo(prisma),
  announcementRepo: createAnnouncementRepo(prisma),
  meetingRepo: createMeetingRepo(prisma),
  complaintRepo: createComplaintRepo(prisma),
  letterRepo: createLetterRepo(prisma),
  transparencyRepo: createTransparencyRepo(prisma),
  dashboardExtraRepo: createDashboardExtraRepo(prisma),
});
