import {
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { User } from './entities/user.entity';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { UserRole } from '../../common/constants/user-role.enum';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  private toSafeProfile(user: User): {
    id: string;
    email: string;
    name: string;
    phoneNumber: string | null;
    role: User['role'];
    isActive: boolean;
    emailVerified: boolean;
  } {
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      phoneNumber: user.phoneNumber,
      role: user.role,
      isActive: user.isActive,
      emailVerified: user.emailVerified,
    };
  }

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
  ) {}

  async findById(id: string): Promise<{
    id: string;
    email: string;
    name: string;
    phoneNumber: string | null;
    role: User['role'];
    isActive: boolean;
    emailVerified: boolean;
  } | null> {
    const user = await this.userRepo.findOne({
      where: { id },
      select: [
        'id',
        'email',
        'name',
        'phoneNumber',
        'role',
        'isActive',
        'emailVerified',
      ],
    });

    return user ? this.toSafeProfile(user) : null;
  }

  /**
   * Loads a user by email for AUTH purposes. Explicitly selects the
   * password_hash column because the entity marks it `select: false`.
   */
  async findByEmail(email: string): Promise<User | null> {
    return this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.email = :email', { email: email.toLowerCase() })
      .getOne();
  }

  async findByIdWithPassword(id: string): Promise<User | null> {
    return this.userRepo
      .createQueryBuilder('user')
      .addSelect('user.passwordHash')
      .where('user.id = :id', { id })
      .getOne();
  }

  async create(data: {
    email: string;
    passwordHash?: string | null;
    name: string;
    phoneNumber?: string;
    role?: UserRole;
    mfaEnabled?: boolean;
    emailVerified?: boolean;
    oauthProvider?: string | null;
    oauthSubject?: string | null;
  }): Promise<User> {
    const existing = await this.findByEmail(data.email);
    if (existing) {
      throw new ConflictException('An account with this email already exists');
    }

    const user = this.userRepo.create({
      email: data.email.toLowerCase(),
      passwordHash: data.passwordHash ?? null,
      name: data.name,
      phoneNumber: data.phoneNumber ?? null,
      role: data.role ?? UserRole.CUSTOMER,
      mfaEnabled: data.mfaEnabled ?? false,
      emailVerified: data.emailVerified ?? false,
      oauthProvider: data.oauthProvider ?? null,
      oauthSubject: data.oauthSubject ?? null,
    });

    return this.userRepo.save(user);
  }

  async updateProfile(
    userId: string,
    dto: UpdateProfileDto,
  ): Promise<{
    id: string;
    email: string;
    name: string;
    phoneNumber: string | null;
    role: User['role'];
    isActive: boolean;
    emailVerified: boolean;
  }> {
    const user = await this.userRepo.findOne({
      where: { id: userId },
      select: [
        'id',
        'email',
        'name',
        'phoneNumber',
        'role',
        'isActive',
        'emailVerified',
      ],
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (dto.name !== undefined) {
      user.name = dto.name;
    }

    const updated = await this.userRepo.save(user);
    return this.toSafeProfile(updated);
  }

  async setActive(userId: string, isActive: boolean): Promise<void> {
    await this.userRepo.update(userId, { isActive });
  }

  async softDeleteById(userId: string): Promise<void> {
    const result = await this.userRepo.softDelete(userId);
    if (!result.affected) {
      throw new NotFoundException('User not found');
    }
  }

  async updatePassword(userId: string, newPasswordHash: string): Promise<void> {
    await this.userRepo.update(userId, { passwordHash: newPasswordHash });
  }

  async updateVerificationStatus(
    userId: string,
    status: { emailVerified?: boolean },
  ): Promise<void> {
    await this.userRepo.update(userId, status);
  }
}
