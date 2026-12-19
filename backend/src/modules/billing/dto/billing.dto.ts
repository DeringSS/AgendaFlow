import { ApiProperty } from '@nestjs/swagger';
import { IsUUID } from 'class-validator';

export class CreateCheckoutDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsUUID()
  planId: string;
}

export class CreatePortalDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;
}
