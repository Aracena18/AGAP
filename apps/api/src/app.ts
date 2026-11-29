import 'reflect-metadata';
import { Module } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { MemberDomainPorts } from '../../../packages/contracts/src/ports.js';
import { configureHttpPipeline } from './http/middleware.js';
import { SYSTEM_SERVICES, SystemController, type SystemServices } from './http/system.controller.js';
import { assertConnectedLending, assertFictionalPilot, assertLocalPresentation, type Config } from './platform/config.js';
import { createPool, PostgresUnitOfWork } from './platform/database.js';
import { PostgresMemberUnitOfWork } from './platform/member-database.js';
import { AccountingModule } from './modules/accounting/accounting.module.js';
import { AccountingService } from './modules/accounting/accounting.service.js';
import { ReconciliationService } from './modules/accounting/reconciliation.service.js';
import { TrialBalanceService } from './modules/accounting/trial-balance.service.js';
import { ApplicationsModule } from './modules/applications/applications.module.js';
import { ApplicationsService } from './modules/applications/applications.service.js';
import { MemberApplicationsService } from './modules/applications/member-applications.service.js';
import { DecisionReviewService } from './modules/decisions/decision-review.service.js';
import type { DecisionServices } from './modules/decisions/decisions.controller.js';
import { DecisionsModule } from './modules/decisions/decisions.module.js';
import { decisionMemberPorts, DecisionsService } from './modules/decisions/decisions.service.js';
import { LendingDecisionProducers } from './modules/decisions/lending-producers.js';
import { DecisionStaffReads } from './modules/decisions/staff-read.service.js';
import { configureWorkflow, requireRelease } from './modules/evidence/configure.js';
import { WorkflowDecisionProducer } from './modules/evidence/decision-basis.producer.js';
import { EvidenceModule } from './modules/evidence/evidence.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { IdentityService } from './modules/identity/identity.service.js';
import { StaffService } from './modules/identity/staff.service.js';
import { MemberPortalModule } from './modules/member-portal/member-portal.module.js';
import { MemberPortalService, unavailableMemberDomains } from './modules/member-portal/member-portal.service.js';
import { MembersModule } from './modules/members/members.module.js';
import { MembersService } from './modules/members/members.service.js';
import { AssistedCheckInsService } from './modules/monitoring/assisted-check-ins.service.js';
import { MonitoringModule } from './modules/monitoring/monitoring.module.js';
import { MonitoringService } from './modules/monitoring/monitoring.service.js';
import { CheckInSummaryService, SupportCorrections } from './modules/monitoring/support-expansion.service.js';
import { configurePilot } from './modules/pilot/configure.js';
import { PilotModule } from './modules/pilot/pilot.module.js';
import { PreparedReviewService } from './modules/reviews/prepared.service.js';
import { ReviewsModule } from './modules/reviews/reviews.module.js';
import { configureReviews, type ReviewService } from './modules/reviews/reviews.service.js';
import { ConnectedMoneyService } from './modules/servicing/connected-money.service.js';
import { LendingMoneyProducers } from './modules/servicing/lending-money.producers.js';
import { LoanReads } from './modules/servicing/loan-reads.js';
import { ServicingModule } from './modules/servicing/servicing.module.js';
import { ServicingService } from './modules/servicing/servicing.service.js';

export async function createApp(config: Config, memberDomains?: MemberDomainPorts) {
  assertLocalPresentation(config);
  assertFictionalPilot(config);
  assertConnectedLending(config);
  if (config.EVIDENCE_RECORD_MODE === 'real') {
    if (config.NODE_ENV !== 'production') throw new Error('Real records require production and institutional release.');
    await requireRelease(process.env);
  }
  const database = createPool(config.DATABASE_URL);
  const identityDatabase = createPool(config.IDENTITY_DATABASE_URL);
  try {
    for (const pool of [database, identityDatabase]) {
      const result = await pool.query<{ rolsuper: boolean; rolbypassrls: boolean }>('SELECT rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user');
      if (result.rows[0].rolsuper || result.rows[0].rolbypassrls) throw new Error('API database credentials must not be superuser or BYPASSRLS roles.');
      const owned = await pool.query("SELECT 1 FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname IN ('platform','identity','members','applications','portal','evidence','credit','accounting','monitoring','decisions','servicing','reviews') AND c.relkind IN ('r','p') AND pg_has_role(current_user,c.relowner,'MEMBER') LIMIT 1");
      if (owned.rowCount) throw new Error('API database credentials must not own application tables or inherit their owner role.');
    }
    const guarded = { materialGuard: config.FICTIONAL_PILOT_ENABLED, lendingGuard: config.CONNECTED_LENDING_ENABLED };
    const uow = new PostgresUnitOfWork(database, guarded);
    const memberUow = new PostgresMemberUnitOfWork(database, guarded);
    const workflow = config.EVIDENCE_WORKFLOW_ENABLED ? await configureWorkflow(config, uow, memberUow) : null;
    const members = new MembersService(uow, config.PRIVACY_NOTICE_VERSION);
    const applications = new ApplicationsService(uow, members);
    const identity = new IdentityService(identityDatabase, config);
    const staff = new StaffService(new PostgresUnitOfWork(identityDatabase, guarded));
    const system: SystemServices = {
      config,
      database,
      identityDatabase,
      async onModuleDestroy() {
        await Promise.all([database.end(), identityDatabase.end()]);
      },
    };
    const producers = config.CONNECTED_LENDING_ENABLED && workflow ? new LendingDecisionProducers(new WorkflowDecisionProducer(workflow.workflow), true) : null;
    const decisionServices: DecisionServices | null = producers
      ? { reads: new DecisionStaffReads(uow, producers), commands: new DecisionsService(uow, producers), reviews: new DecisionReviewService(uow, producers) }
      : null;
    const moneyProducers = producers ? new LendingMoneyProducers(producers, true) : null;
    const origination = moneyProducers ? new ServicingService(uow, moneyProducers) : null;
    const connectedMoney = moneyProducers ? new ConnectedMoneyService(uow, moneyProducers, new AccountingService()) : null;
    let reviews: ReviewService | null = null;
    const pilot = config.FICTIONAL_PILOT_ENABLED
      ? configurePilot({ uow, memberUow, workflow: workflow!.workflow, readiness: (tx, id, options) => reviews!.readyGuard(tx, id, options) })
      : null;
    if (pilot) reviews = configureReviews({ uow, workflow: workflow!.workflow, adapter: workflow!.ai?.reviewAdapter() ?? null, basis: pilot.basis });
    const loanReads = pilot?.loans ?? connectedMoney?.loans ?? new LoanReads(uow);
    const monitoring = new MonitoringService(uow, loanReads);
    const assistance = new AssistedCheckInsService(uow, loanReads, config.PRIVACY_NOTICE_VERSION, config.EVIDENCE_RECORD_MODE === 'fictional');
    const reconciliations = new ReconciliationService(new PostgresUnitOfWork(database, { isolation: 'repeatable read' }), loanReads);
    const trialBalances = new TrialBalanceService(new PostgresUnitOfWork(database, { isolation: 'repeatable read' }));
    const corrections = new SupportCorrections(loanReads);
    const checkInSummary = new CheckInSummaryService(new PostgresUnitOfWork(database, { isolation: 'repeatable read' }));
    const domains: MemberDomainPorts = memberDomains ?? {
      ...unavailableMemberDomains,
      ...(decisionServices ? decisionMemberPorts(decisionServices.commands) : {}),
      loans: tx => loanReads.memberLoans(tx),
      support: tx => monitoring.memberHistory(tx),
      supportPage: (tx, query) => monitoring.memberHistoryPage(tx, query),
      requestSupport: (tx, data, key) => monitoring.submit(tx, data, key),
      correctSupport: (tx, id, data, key) => corrections.correct(tx, id, data, key),
      supportCorrectionLink: (tx, id) => corrections.link(tx, id),
      supportCorrectionSource: (tx, id) => corrections.source(tx, id),
      recoverSupportCorrection: (tx, id, data, key) => corrections.recover(tx, id, data, key),
      assistedCheckIns: (tx, q) => assistance.memberList(tx, q),
      assistedCheckIn: (tx, id) => assistance.memberGet(tx, id),
      confirmAssistedCheckIn: (tx, id, data, version, key) => assistance.confirm(tx, id, data, version, key),
      declineAssistedCheckIn: (tx, id, data, version, key) => assistance.decline(tx, id, data, version, key),
      ...pilot?.memberDomains,
    };
    const portal = new MemberPortalService(memberUow, new MemberApplicationsService(memberUow, config.PRIVACY_NOTICE_VERSION), config.PRIVACY_NOTICE_VERSION, domains, config.EVIDENCE_RECORD_MODE === 'fictional');
    const prepared = workflow && config.NODE_ENV !== 'production' && config.EVIDENCE_RECORD_MODE === 'fictional'
      ? new PreparedReviewService(workflow.workflow, uow, memberUow)
      : null;

    @Module({
      imports: [
        IdentityModule.forRoot({ config, identity, identityDatabase, staff }),
        MembersModule.forRoot(members),
        ApplicationsModule.forRoot(applications),
        MemberPortalModule.forRoot({ config, identity, identityDatabase, portal, workflow }),
        EvidenceModule.forRoot(workflow),
        DecisionsModule.forRoot(decisionServices),
        ServicingModule.forRoot({ origination, connectedMoney }),
        AccountingModule.forRoot({ reconciliations, trialBalances }),
        MonitoringModule.forRoot({ monitoring, assistance, checkInSummary }),
        ReviewsModule.forRoot({ reviews, prepared }),
        PilotModule.forRoot(pilot?.service ?? null),
      ],
      controllers: [SystemController],
      providers: [{ provide: SYSTEM_SERVICES, useValue: system }],
    })
    class AppModule {}

    const app = await NestFactory.create<NestExpressApplication>(AppModule, { logger: false, bodyParser: false, abortOnError: false });
    configureHttpPipeline(app, { config, identity, identityDatabase });
    await app.init();
    return app;
  } catch (error) {
    await Promise.all([database.end(), identityDatabase.end()]);
    throw error;
  }
}
