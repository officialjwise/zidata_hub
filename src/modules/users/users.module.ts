import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { User } from './entities/user.entity';
import { SavedRecipient } from './entities/saved-recipient.entity';
import { UsersService } from './users.service';
import { SavedRecipientsService } from './saved-recipients.service';
import { UsersController } from './users.controller';

@Module({
  imports: [TypeOrmModule.forFeature([User, SavedRecipient])],
  providers: [UsersService, SavedRecipientsService],
  controllers: [UsersController],
  exports: [UsersService, SavedRecipientsService],
})
export class UsersModule {}
