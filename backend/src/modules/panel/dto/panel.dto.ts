import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEmail,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';

export class CrearCitaManualDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsUUID()
  servicioId: string;

  @ApiProperty()
  @IsUUID()
  profesionalId: string;

  @ApiProperty()
  @IsDateString()
  inicio: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  clienteNombre: string;

  @ApiProperty()
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  clienteWhatsapp: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notasInternas?: string;
}

export class CambiarEstadoCitaDto {
  @ApiProperty({ enum: ['confirmada', 'completada', 'no_asistio', 'cancelada_negocio'] })
  @IsIn(['confirmada', 'completada', 'no_asistio', 'cancelada_negocio'])
  estado: 'confirmada' | 'completada' | 'no_asistio' | 'cancelada_negocio';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

export class ServicioDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  descripcion?: string;

  @ApiProperty({ example: 30 })
  @IsInt()
  @Min(5)
  @Max(480)
  duracionMin: number;

  @ApiPropertyOptional({ example: 5 })
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  bufferMin?: number;

  @ApiProperty({ example: 5000 })
  @IsNumber()
  @Min(0)
  precio: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  orden?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiereAdelanto?: boolean;

  @ApiPropertyOptional({ enum: ['fijo', 'porcentaje'] })
  @IsOptional()
  @IsIn(['fijo', 'porcentaje'])
  adelantoTipo?: 'fijo' | 'porcentaje';

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  adelantoValor?: number;
}

export class ActualizarServicioDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  descripcion?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(5)
  @Max(480)
  duracionMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(0)
  @Max(60)
  bufferMin?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(0)
  precio?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  orden?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  requiereAdelanto?: boolean;

  @ApiPropertyOptional({ enum: ['fijo', 'porcentaje'] })
  @IsOptional()
  @IsIn(['fijo', 'porcentaje'])
  adelantoTipo?: 'fijo' | 'porcentaje';

  @ApiPropertyOptional({ example: 25 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  adelantoValor?: number;
}

export class ProfesionalDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  bio?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class ActualizarProfesionalDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(300)
  bio?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  orden?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  activo?: boolean;
}

export class ActualizarClienteDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  email?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notas?: string | null;
}

export class AsignarServiciosDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @IsUUID('all', { each: true })
  servicioIds: string[];
}

export class IntervaloHorarioDto {
  @ApiProperty({ minimum: 0, maximum: 6 })
  @IsInt()
  @Min(0)
  @Max(6)
  dia_semana: number;

  @ApiProperty({ example: '09:00' })
  @IsString()
  hora_inicio: string;

  @ApiProperty({ example: '12:00' })
  @IsString()
  hora_fin: string;
}

export class GuardarHorarioDto {
  @ApiProperty({ type: [IntervaloHorarioDto] })
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => IntervaloHorarioDto)
  intervalos: IntervaloHorarioDto[];
}

export class BloqueoDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  profesionalId?: string;

  @ApiProperty()
  @IsDateString()
  inicioTs: string;

  @ApiProperty()
  @IsDateString()
  finTs: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(120)
  motivo?: string;
}

export class ActualizarNegocioDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  descripcion?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  whatsapp?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  telefono?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(200)
  direccion?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  google_maps_url?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  instagram?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  color_primario?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @IsIn([5, 10, 15, 20, 30, 60])
  intervalo_slots_min?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  anticipacion_min_horas?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  ventana_reserva_dias?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  cancelacion_limite_horas?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  confirmacion_automatica?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  ocultar_branding?: boolean;
}

export class CrearInvitacionDto {
  @ApiProperty()
  @IsUUID()
  negocioId: string;

  @ApiProperty()
  @IsUUID()
  profesionalId: string;

  @ApiProperty({ example: 'barbero@tu-negocio.com' })
  @IsEmail()
  @MaxLength(160)
  email: string;
}

export class ActualizarEstadoListaEsperaDto {
  @ApiProperty({ enum: ['esperando', 'notificado', 'reservado', 'expirado'] })
  @IsIn(['esperando', 'notificado', 'reservado', 'expirado'])
  estado: 'esperando' | 'notificado' | 'reservado' | 'expirado';
}

export class ActualizarResenaDto {
  @ApiProperty()
  @IsBoolean()
  visible: boolean;
}
