import { readFile } from 'node:fs/promises';
import { Controller, Get, Inject } from '@nestjs/common';
import type { Pool } from 'pg';
import { CONTRACT_VERSION } from '../../../../packages/contracts/src/schemas.js';
import type { Config } from '../platform/config.js';

export const SYSTEM_SERVICES = Symbol('SYSTEM_SERVICES');
export interface SystemServices {
  config: Config;
  database: Pool;
  identityDatabase: Pool;
  onModuleDestroy(): Promise<void>;
}

@Controller()
export class SystemController {
  constructor(@Inject(SYSTEM_SERVICES) private readonly services: SystemServices) {}

  @Get('health')
  async health() {
    await Promise.all([this.services.database.query('SELECT 1'), this.services.identityDatabase.query('SELECT 1')]);
    return { status: 'ok', contractVersion: CONTRACT_VERSION };
  }

  @Get('openapi.json')
  async openapi() {
    return JSON.parse(await readFile('packages/contracts/openapi.json', 'utf8')) as unknown;
  }

  @Get('capabilities')
  capabilities() {
    return {
      contractVersion: CONTRACT_VERSION,
      modules: [
        { name: 'servicing.connected_money', owner: 'Benedict', state: this.services.config.CONNECTED_LENDING_ENABLED ? 'available' : 'contract_only' },
        { name: 'platform', owner: 'Robert', state: 'available' },
        { name: 'identity', owner: 'Robert', state: 'available' },
        { name: 'members', owner: 'Robert', state: 'available' },
        { name: 'applications', owner: 'Robert', state: 'available' },
        { name: 'member_portal', owner: 'Robert', state: 'available' },
        { name: 'evidence', owner: 'Aaron', state: this.services.config.EVIDENCE_WORKFLOW_ENABLED ? 'available' : 'contract_only' },
        { name: 'credit', owner: 'Aaron', state: this.services.config.EVIDENCE_WORKFLOW_ENABLED ? 'available' : 'contract_only' },
        { name: 'decisions.staff_review', owner: 'Benedict', state: this.services.config.CONNECTED_LENDING_ENABLED ? 'available' : 'contract_only' },
        { name: 'decisions.member_acceptance', owner: 'Benedict', state: this.services.config.CONNECTED_LENDING_ENABLED ? 'available' : 'contract_only' },
        { name: 'servicing.pending_origination', owner: 'Benedict', state: this.services.config.CONNECTED_LENDING_ENABLED ? 'available' : 'contract_only' },
        { name: 'decisions', owner: 'Benedict', state: this.services.config.FICTIONAL_PILOT_ENABLED ? 'available' : 'contract_only' },
        { name: 'servicing', owner: 'Benedict', state: this.services.config.FICTIONAL_PILOT_ENABLED ? 'available' : 'contract_only' },
        { name: 'accounting', owner: 'Earl', state: this.services.config.FICTIONAL_PILOT_ENABLED ? 'available' : 'contract_only' },
        { name: 'monitoring', owner: 'Earl', state: 'available' },
        { name: 'priority_review', owner: 'Aaron', state: this.services.config.FICTIONAL_PILOT_ENABLED ? 'available' : 'contract_only' },
        { name: 'servicing.member_loan_reads', owner: 'Benedict', state: 'available' },
        { name: 'accounting.principal_reconciliation', owner: 'Earl', state: 'available' },
        { name: 'monitoring.payment_help', owner: 'Earl', state: 'available' },
        { name: 'monitoring.follow_ups', owner: 'Earl', state: 'available' },
      ],
    };
  }
}
