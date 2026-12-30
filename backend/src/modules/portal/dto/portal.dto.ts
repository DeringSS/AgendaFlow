import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsEmail,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

export class DiasDisponiblesQueryDto {
  @ApiProperty()
  @IsUUID()
  servicioId: string;

  @ApiProperty({ example: '2026-12-20' })
  @IsDateString()
  desde: string;

  @ApiProperty({ example: '2027-01-19' })
  @IsDateString()
  hasta: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  profesionalId?: string;
}

export class HorasDisponiblesQueryDto {
  @ApiProperty()
  @IsUUID()
  servicioId: string;

  @ApiProperty({ example: '2026-12-21' })
  @IsDateString()
  fecha: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  profesionalId?: string;
}

export class CrearCitaPublicaDto {
  @ApiProperty()
  @IsUUID()
  servicioId: string;

  @ApiProperty({ example: '2026-12-21T16:00:00Z' })
  @IsDateString()
  inicio: string;

  @ApiProperty({ example: 'Juan Pérez' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre: string;

  @ApiProperty({ example: '88887766' })
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  whatsapp: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiPropertyOptional({ example: 'Degradado bajo' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notas?: string;
}

export class UnirseListaEsperaDto {
  @ApiProperty()
  @IsUUID()
  servicioId: string;

  @ApiProperty({ example: '2026-12-31' })
  @IsDateString()
  fecha: string;

  @ApiProperty({ example: 'Sofía Vargas' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre: string;

  @ApiProperty({ example: '88887766' })
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  whatsapp: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiPropertyOptional({ example: 'sofia@correo.com' })
  @IsOptional()
  @IsEmail()
  @MaxLength(160)
  email?: string;

  @ApiPropertyOptional({ example: 'Prefiero en la mañana' })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  notas?: string;
}
