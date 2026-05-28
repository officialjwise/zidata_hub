import {
  Controller,
  DefaultValuePipe,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  ParseIntPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from '@nestjs/swagger';
import { WalletService } from './wallet.service';
import { WalletBalanceDto } from './dto/deposit.dto';
import {
  CurrentUser,
  JwtPayload,
} from '../../common/decorators/current-user.decorator';
import { ResponseMessage } from '../../common/decorators/response-message.decorator';
import { UserRole } from '../../common/constants/user-role.enum';

@ApiTags('wallet')
@Controller('wallet')
@ApiBearerAuth()
export class WalletController {
  constructor(private readonly walletService: WalletService) {}

  @Get('balance')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Wallet balance retrieved successfully')
  @ApiOperation({
    summary: 'Get current wallet balance',
    description:
      "Returns the caller's platform wallet balance. Super-admins do not have " +
      'a wallet.',
  })
  @ApiResponse({
    status: 200,
    description: 'Wallet balance',
    type: WalletBalanceDto,
  })
  @ApiResponse({ status: 401, description: 'Not authenticated' })
  @ApiResponse({ status: 403, description: 'Admins do not have a wallet' })
  async getBalance(@CurrentUser() user: JwtPayload): Promise<WalletBalanceDto> {
    if (user.role === (UserRole.SUPER_ADMIN as string)) {
      throw new ForbiddenException('Super-admins do not have a wallet.');
    }
    return this.walletService.getBalance(user.sub);
  }

  @Get('ledger')
  @HttpCode(HttpStatus.OK)
  @ResponseMessage('Wallet ledger retrieved successfully')
  @ApiOperation({
    summary: 'List wallet ledger entries (paginated, newest first)',
    description:
      'Returns every credit and debit posted to the wallet — purchases, ' +
      'refunds, and admin adjustments. The ledger is append-only and is ' +
      'the authoritative source of balance history.',
  })
  async listLedger(
    @CurrentUser() user: JwtPayload,
    @Query('page', new DefaultValuePipe(1), ParseIntPipe) page: number,
    @Query('limit', new DefaultValuePipe(20), ParseIntPipe) limit: number,
  ) {
    return this.walletService.listLedgerEntries(user.sub, page, limit);
  }
}
