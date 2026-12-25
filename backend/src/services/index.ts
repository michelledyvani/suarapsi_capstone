import type {
  AccountRepo,
  AnnouncementRepo,
  AuditRepo,
  ComplaintRepo,
  DashboardExtraRepo,
  DashboardRepo,
  EventRepo,
  FinanceRepo,
  LetterRepo,
  MeetingRepo,
  RefreshTokenRepo,
  RtRepo,
  TransparencyRepo,
  UserRepo,
} from '../repositories/interfaces.js';
import { makeAuditService, type AuditService } from './auditService.js';
import { makeAuthService, type AuthService } from './authService.js';
import { makeUserAdminService, type UserAdminService } from './userAdminService.js';
import { makeFinanceService, type FinanceService } from './financeService.js';
import { makeDashboardService, type DashboardService } from './dashboardService.js';
import { makeAccountService, type AccountService } from './accountService.js';
import { makeEventService, type EventService } from './eventService.js';
import { makeAnnouncementService, type AnnouncementService } from './announcementService.js';
import { makeCommunityService, type CommunityService } from './communityService.js';

export interface Repos {
  userRepo: UserRepo;
  rtRepo: RtRepo;
  refreshRepo: RefreshTokenRepo;
  auditRepo: AuditRepo;
  financeRepo: FinanceRepo;
  dashboardRepo: DashboardRepo;
  accountRepo: AccountRepo;
  eventRepo: EventRepo;
  announcementRepo: AnnouncementRepo;
  meetingRepo: MeetingRepo;
  complaintRepo: ComplaintRepo;
  letterRepo: LetterRepo;
  transparencyRepo: TransparencyRepo;
  dashboardExtraRepo: DashboardExtraRepo;
}

export interface Services {
  auth: AuthService;
  admin: UserAdminService;
  audit: AuditService;
  finance: FinanceService;
  dashboard: DashboardService;
  account: AccountService;
  event: EventService;
  announcement: AnnouncementService;
  community: CommunityService;
}

/** Composition root murni: rangkai service dari kumpulan repo apa pun. */
export function buildServices(repos: Repos): Services {
  const audit = makeAuditService(repos.auditRepo);
  const auth = makeAuthService({
    userRepo: repos.userRepo,
    rtRepo: repos.rtRepo,
    refreshRepo: repos.refreshRepo,
    audit,
  });
  const admin = makeUserAdminService(repos.userRepo, audit);
  const finance = makeFinanceService(repos.financeRepo, audit);
  const dashboard = makeDashboardService(repos.dashboardRepo, repos.financeRepo, repos.dashboardExtraRepo);
  const account = makeAccountService(repos.accountRepo, repos.userRepo, repos.refreshRepo, audit);
  const event = makeEventService(repos.eventRepo, audit);
  const announcement = makeAnnouncementService(repos.announcementRepo, audit);
  const community = makeCommunityService(repos.meetingRepo, repos.complaintRepo, repos.letterRepo, repos.transparencyRepo, repos.userRepo, audit);
  return { auth, admin, audit, finance, dashboard, account, event, announcement, community };
}
