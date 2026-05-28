import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuditLog } from './entities/audit-log.entity';

export interface AuditLogPayload {
  entityType: string;
  entityId: string;
  action: string;
  actorId?: string;
  actorType?: 'user' | 'admin' | 'system';
  metadata?: Record<string, unknown>;
  ipAddress?: string;
}

/**
 * Append-only audit service. Other modules inject this to record state changes.
 * The audit_logs table must never be updated or deleted from.
 */
@Injectable()
export class AuditService {
  private readonly logger = new Logger(AuditService.name);

  constructor(
    @InjectRepository(AuditLog)
    private readonly auditRepo: Repository<AuditLog>,
  ) {}

  async log(payload: AuditLogPayload): Promise<void> {
    try {
      const entry = this.auditRepo.create({
        entityType: payload.entityType,
        entityId: payload.entityId,
        action: payload.action,
        actorId: payload.actorId ?? null,
        actorType: payload.actorType ?? 'system',
        metadata: payload.metadata ?? null,
        ipAddress: payload.ipAddress ?? null,
      });

      await this.auditRepo.save(entry);
    } catch (error) {
      // Audit log failure must never break the main flow — log and continue
      this.logger.error(
        `Failed to write audit log: ${payload.action} on ${payload.entityType}:${payload.entityId}`,
        error instanceof Error ? error.message : String(error),
        AuditService.name,
      );
    }
  }
}
