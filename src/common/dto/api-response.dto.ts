import { ApiProperty } from '@nestjs/swagger';

export class ApiResponseDto<T> {
  @ApiProperty({ example: true })
  success: boolean;

  @ApiProperty()
  data: T;

  @ApiProperty({ example: 'Operation successful', required: false })
  message?: string;

  constructor(data: T, message?: string, success = true) {
    this.success = success;
    this.data = data;
    this.message = message;
  }
}

export class ApiErrorDto {
  @ApiProperty({ example: false })
  success: boolean;

  @ApiProperty({
    example: { code: 'VALIDATION_ERROR', message: 'Validation failed' },
  })
  error: {
    code: string;
    message: string;
    details?: unknown[];
  };

  constructor(code: string, message: string, details?: unknown[]) {
    this.success = false;
    this.error = { code, message, details };
  }
}
