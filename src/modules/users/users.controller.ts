import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { UsersService } from './users.service';
import { SavedRecipientsService } from './saved-recipients.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import {
  CreateSavedRecipientDto,
  UpdateSavedRecipientDto,
} from './dto/saved-recipient.dto';
import {
  CurrentUser,
  JwtPayload,
} from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';

@ApiTags('users')
@ApiBearerAuth()
@Controller('users')
export class UsersController {
  constructor(
    private readonly usersService: UsersService,
    private readonly savedRecipientsService: SavedRecipientsService,
  ) {}

  @Get('profile')
  @ResponseMessage('Profile retrieved successfully')
  @ApiOperation({ summary: 'Get the current authenticated user profile' })
  @ApiResponse({ status: 200, description: 'User profile returned' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async getProfile(@CurrentUser() user: JwtPayload) {
    return this.usersService.findById(user.sub);
  }

  @Patch('profile')
  @ResponseMessage('Profile updated successfully')
  @ApiOperation({ summary: 'Update the current user profile (name, phone)' })
  @ApiResponse({ status: 200, description: 'Profile updated' })
  @ApiResponse({ status: 400, description: 'Validation error' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async updateProfile(
    @CurrentUser() user: JwtPayload,
    @Body() dto: UpdateProfileDto,
  ) {
    return this.usersService.updateProfile(user.sub, dto);
  }

  @Delete('profile')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft delete the current user profile' })
  @ApiResponse({ status: 204, description: 'Profile deleted' })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  async deleteProfile(@CurrentUser() user: JwtPayload): Promise<void> {
    await this.usersService.softDeleteById(user.sub);
  }

  // ── Saved recipients (registered-user benefit) ────────────────────────

  @Get('recipients')
  @ResponseMessage('Saved recipients retrieved')
  @ApiOperation({
    summary: 'List my saved recipients (most-recently-used first)',
    description:
      'Registered customers and agents can save phone numbers + optional ' +
      "labels + preferred network so the dashboard's recent-recipients " +
      'picker can default the next order without re-typing.',
  })
  async listRecipients(@CurrentUser() user: JwtPayload) {
    return this.savedRecipientsService.list(user.sub);
  }

  @Post('recipients')
  @HttpCode(HttpStatus.CREATED)
  @ResponseMessage('Recipient saved')
  @ApiOperation({
    summary: 'Save a new recipient (phone + optional label + network)',
  })
  @ApiResponse({ status: 201, description: 'Recipient created' })
  @ApiResponse({ status: 400, description: 'Invalid phone number' })
  @ApiResponse({
    status: 409,
    description: 'Recipient already saved (returns existing id)',
  })
  async createRecipient(
    @CurrentUser() user: JwtPayload,
    @Body() dto: CreateSavedRecipientDto,
  ) {
    return this.savedRecipientsService.create(user.sub, dto);
  }

  @Patch('recipients/:id')
  @ResponseMessage('Recipient updated')
  async updateRecipient(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSavedRecipientDto,
  ) {
    return this.savedRecipientsService.update(user.sub, id, dto);
  }

  @Delete('recipients/:id')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Soft-delete a saved recipient' })
  async deleteRecipient(
    @CurrentUser() user: JwtPayload,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    await this.savedRecipientsService.remove(user.sub, id);
  }
}
