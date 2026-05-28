import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { SavedRecipient } from './entities/saved-recipient.entity';
import { Network } from '../../common/constants/network.enum';
import { validateGhanaianPhone } from '../../common/utils/phone-validator';

const MAX_RECIPIENTS_PER_USER = 50;

export interface CreateRecipientInput {
  phoneNumber: string;
  label?: string | null;
  network?: Network | null;
}

export interface UpdateRecipientInput {
  label?: string | null;
  network?: Network | null;
}

@Injectable()
export class SavedRecipientsService {
  constructor(
    @InjectRepository(SavedRecipient)
    private readonly repo: Repository<SavedRecipient>,
  ) {}

  /**
   * Create a saved recipient. Phone numbers are normalised through
   * validateGhanaianPhone — invalid numbers return 400, and "already saved"
   * returns 409 with the existing row id so the dashboard can highlight it.
   */
  async create(
    userId: string,
    input: CreateRecipientInput,
  ): Promise<SavedRecipient> {
    const normalised = validateGhanaianPhone(input.phoneNumber);
    if (!normalised) {
      throw new BadRequestException(
        'phoneNumber must be a valid Ghanaian number (0XXXXXXXXX or +233XXXXXXXXX)',
      );
    }

    // Hard cap to prevent unbounded list growth.
    const liveCount = await this.repo.count({
      where: { userId, deletedAt: IsNull() },
    });
    if (liveCount >= MAX_RECIPIENTS_PER_USER) {
      throw new ForbiddenException(
        `Recipient list is full (${MAX_RECIPIENTS_PER_USER}). Remove some before adding more.`,
      );
    }

    const existing = await this.repo.findOne({
      where: { userId, phoneNumber: normalised, deletedAt: IsNull() },
    });
    if (existing) {
      throw new ConflictException({
        message: 'Recipient already saved',
        recipientId: existing.id,
      });
    }

    const saved = await this.repo.save(
      this.repo.create({
        userId,
        phoneNumber: normalised,
        label: input.label?.trim() || null,
        network: input.network ?? null,
      }),
    );
    return saved;
  }

  /** List active recipients for a user, ordered by most-recently-used. */
  async list(userId: string): Promise<SavedRecipient[]> {
    return this.repo.find({
      where: { userId, deletedAt: IsNull() },
      order: {
        lastUsedAt: { direction: 'DESC', nulls: 'LAST' },
        createdAt: 'DESC',
      },
    });
  }

  async findOne(userId: string, id: string): Promise<SavedRecipient> {
    const r = await this.repo.findOne({
      where: { id, userId, deletedAt: IsNull() },
    });
    if (!r) {
      throw new NotFoundException(`Recipient ${id} not found`);
    }
    return r;
  }

  async update(
    userId: string,
    id: string,
    input: UpdateRecipientInput,
  ): Promise<SavedRecipient> {
    const r = await this.findOne(userId, id);
    if (input.label !== undefined) r.label = input.label?.trim() || null;
    if (input.network !== undefined) r.network = input.network;
    return this.repo.save(r);
  }

  async remove(userId: string, id: string): Promise<void> {
    const r = await this.findOne(userId, id);
    r.deletedAt = new Date();
    await this.repo.save(r);
  }

  /**
   * Bump `last_used_at` + `use_count` for a recipient (idempotent on
   * not-existing). Called from the order-creation flow when the order's
   * phone number matches a saved recipient. Best-effort — failures are
   * swallowed so a missing recipient never blocks an order.
   */
  async markUsed(userId: string, phoneNumber: string): Promise<void> {
    const normalised = validateGhanaianPhone(phoneNumber);
    if (!normalised) return;
    try {
      await this.repo.update(
        { userId, phoneNumber: normalised, deletedAt: IsNull() },
        { lastUsedAt: new Date(), useCount: () => 'use_count + 1' as never },
      );
    } catch {
      /* best-effort */
    }
  }
}
