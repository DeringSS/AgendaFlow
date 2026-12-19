import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

export class LoginDto {
  @ApiProperty({ example: 'demo@agendaflow.app' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Demo1234!' })
  @IsString()
  @MinLength(6)
  password: string;
}

export class RegisterDto {
  @ApiProperty({ example: 'Carlos Méndez' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  nombreCompleto: string;

  @ApiProperty({ example: 'carlos@barberia.cr' })
  @IsEmail()
  email: string;

  @ApiProperty({ example: 'Segura123!' })
  @IsString()
  @MinLength(8)
  password: string;
}

export class DemoLoginDto {
  @ApiPropertyOptional({ enum: ['barbero', 'superadmin'], default: 'barbero' })
  @IsOptional()
  @IsIn(['barbero', 'superadmin'])
  role?: 'barbero' | 'superadmin';
}
