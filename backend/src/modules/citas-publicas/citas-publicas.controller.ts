import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import {
  IsEmail,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Public } from '../../common/decorators/public.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import { BillingService } from '../billing/billing.service';

class CancelarCitaDto {
  @ApiPropertyOptional({ example: 'No podré asistir por un imprevisto' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

class ReprogramarCitaDto {
  @ApiProperty({ example: '2026-12-31T16:00:00.000Z' })
  @IsISO8601()
  inicio!: string;

  @ApiPropertyOptional({ example: '30000000-0000-4000-8000-000000000001' })
  @IsOptional()
  @IsUUID()
  profesionalId?: string;
}

class CrearResenaDto {
  @ApiProperty({ minimum: 1, maximum: 5, example: 5 })
  @IsInt()
  @Min(1)
  @Max(5)
  calificacion!: number;

  @ApiPropertyOptional({ example: 'Excelente atención y puntualidad' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  comentario?: string;
}

class CrearSinpeCitaDto {
  @ApiProperty({ example: '88887766' })
  @IsString()
  @MinLength(8)
  @MaxLength(20)
  phoneNumber!: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(4)
  identificationType!: number;

  @ApiProperty({ example: '112340567' })
  @IsString()
  @MinLength(6)
  @MaxLength(30)
  identification!: string;

  @ApiProperty({ example: 'Andrés Solís' })
  @IsString()
  @MinLength(2)
  @MaxLength(120)
  holderName!: string;

  @ApiProperty({ example: 'andres@correo.cr' })
  @IsEmail()
  @MaxLength(160)
  email!: string;
}

class ConfirmarPagoCitaDto {
  @ApiProperty()
  @IsString()
  @MinLength(4)
  @MaxLength(120)
  paymentIntentId!: string;
}

@ApiTags('Citas por Token')
@Public()
@Controller('citas/token')
export class CitasPublicasController {
  constructor(
    private readonly supabase: SupabaseService,
    private readonly billing: BillingService,
  ) {}

  @Get(':token')
  @ApiOperation({ summary: 'Consultar detalle de una cita usando su token único' })
  async getByToken(@Param('token') token: string) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('obtener_cita_por_token', { p_token: token });

    throwIfSupabaseError(error);
    if (!data) {
      throw new NotFoundException({
        code: 'CITA_NO_ENCONTRADA',
        message: 'No encontramos la cita solicitada.',
      });
    }
    return data;
  }

  @Post(':token/cancelar')
  @ApiOperation({ summary: 'Cancelar una cita usando su token único' })
  async cancelByToken(@Param('token') token: string, @Body() dto: CancelarCitaDto) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('cancelar_cita_por_token', {
        p_token: token,
        p_motivo: dto.motivo ?? undefined,
      });

    throwIfSupabaseError(error);
    return data;
  }

  @Post(':token/reprogramar')
  @ApiOperation({ summary: 'Reprogramar una cita usando su token único' })
  async rescheduleByToken(@Param('token') token: string, @Body() dto: ReprogramarCitaDto) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('reprogramar_cita_por_token', {
        p_token: token,
        p_nuevo_inicio: dto.inicio,
        p_nuevo_profesional_id: dto.profesionalId ?? undefined,
      });

    throwIfSupabaseError(error);
    return data;
  }

  @Post(':token/resena')
  @ApiOperation({ summary: 'Enviar una reseña verificada para una cita completada' })
  async createReview(@Param('token') token: string, @Body() dto: CrearResenaDto) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('crear_resena_por_token', {
        p_token: token,
        p_calificacion: dto.calificacion,
        p_comentario: dto.comentario ?? undefined,
      });

    throwIfSupabaseError(error);
    return data;
  }

  @Get(':token/pago/status')
  @ApiOperation({ summary: 'Consultar si el pago de seña en línea (ONVO Pay) está habilitado' })
  getDepositStatus() {
    return this.billing.getDepositPaymentStatus();
  }

  @Post(':token/pago/intent')
  @ApiOperation({ summary: 'Crear PaymentIntent de tarjeta ONVO para pagar la seña de una cita' })
  createDepositCardIntent(@Param('token') token: string) {
    return this.billing.createCitaDepositCardIntent(token);
  }

  @Post(':token/pago/sinpe')
  @ApiOperation({ summary: 'Iniciar pago SINPE Móvil ONVO para la seña de una cita' })
  createDepositSinpe(@Param('token') token: string, @Body() dto: CrearSinpeCitaDto) {
    return this.billing.createCitaDepositSinpe(token, dto);
  }

  @Post(':token/pago/confirmar')
  @ApiOperation({ summary: 'Verificar server-to-server el pago de la seña y confirmar la cita' })
  confirmDeposit(@Param('token') token: string, @Body() dto: ConfirmarPagoCitaDto) {
    return this.billing.confirmCitaDepositIntent(token, dto.paymentIntentId);
  }
}
