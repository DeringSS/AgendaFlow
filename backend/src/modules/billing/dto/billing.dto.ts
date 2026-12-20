import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsEmail, IsIn, IsInt, IsString, IsUUID, MaxLength, MinLength } from 'class-validator';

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

export class CreateSinpePaymentDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty({ example: '+50688888888' })
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phoneNumber: string;

  @ApiProperty({ enum: [0, 1, 2, 3, 4, 5, 9], example: 0 })
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2, 3, 4, 5, 9])
  identificationType: number;

  @ApiProperty({ example: '01-1393-1919' })
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  identification: string;

  @ApiProperty({ example: 'María Rodríguez' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  holderName: string;

  @ApiProperty({ example: 'owner@negocio.com' })
  @IsEmail()
  email: string;
}

export class CreateBankTransferDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty({ enum: [0, 1, 2, 3, 4, 5, 9], example: 0 })
  @Type(() => Number)
  @IsInt()
  @IsIn([0, 1, 2, 3, 4, 5, 9])
  identificationType: number;

  @ApiProperty({ example: '01-1393-1919' })
  @IsString()
  @MinLength(5)
  @MaxLength(30)
  identification: string;

  @ApiProperty({ example: 'María Rodríguez' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  holderName: string;

  @ApiProperty({ example: 'owner@negocio.com' })
  @IsEmail()
  email: string;
}

export class ConfirmPaymentIntentDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsString()
  @MinLength(5)
  @MaxLength(120)
  paymentIntentId: string;
}
