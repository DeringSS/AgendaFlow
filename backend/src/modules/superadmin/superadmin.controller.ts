import { Body, Controller, ForbiddenException, Get, NotFoundException, Param, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, IsUUID, Min } from 'class-validator';
import { AccessToken } from '../../common/decorators/current-user.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';

class RegistrarPagoDto {
  @ApiProperty()
  @IsUUID()
  planId: string;

  @ApiProperty({ example: 12000 })
  @IsNumber()
  @Min(0)
  monto: number;

  @ApiProperty({ enum: ['sinpe', 'transferencia', 'tarjeta', 'otro'] })
  @IsIn(['sinpe', 'transferencia', 'tarjeta', 'otro'])
  metodo: string;

  @ApiPropertyOptional({ example: 'SINPE-987654' })
  @IsOptional()
  @IsString()
  referencia?: string;
}

class CambiarEstadoSuscripcionDto {
  @ApiProperty({ enum: ['trial', 'activa', 'vencida', 'suspendida', 'cancelada'] })
  @IsIn(['trial', 'activa', 'vencida', 'suspendida', 'cancelada'])
  estado: 'trial' | 'activa' | 'vencida' | 'suspendida' | 'cancelada';

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  notas?: string;
}

class CambiarActivoDto {
  @ApiProperty()
  @IsBoolean()
  activo: boolean;
}

@ApiTags('Super-Admin')
@ApiBearerAuth()
@Controller('superadmin')
export class SuperAdminController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get('metricas')
  @ApiOperation({ summary: 'Métricas globales de la plataforma' })
  async metricas(@AccessToken() token: string) {
    const { data, error } = await this.supabase.getUserClient(token).rpc('sa_metricas');
    throwIfSupabaseError(error);
    return data;
  }

  @Get('negocios')
  @ApiOperation({ summary: 'Listar todos los negocios registrados' })
  async listarNegocios(@AccessToken() token: string) {
    const { data, error } = await this.supabase.getUserClient(token).rpc('sa_listar_negocios');
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Get('negocios/:id')
  @ApiOperation({ summary: 'Obtener detalle de un negocio, su suscripción y pagos' })
  async detalleNegocio(@Param('id') id: string, @AccessToken() token: string) {
    const client = this.supabase.getUserClient(token);

    const { data: sa } = await client.from('super_admins').select('user_id').maybeSingle();
    if (!sa) {
      throw new ForbiddenException({
        code: 'NO_AUTORIZADO',
        message: 'No tenés permiso para realizar esta acción.',
      });
    }

    const { data: negocio, error: negError } = await client
      .from('negocios')
      .select('*')
      .eq('id', id)
      .maybeSingle();
    throwIfSupabaseError(negError);

    if (!negocio) {
      throw new NotFoundException({
        code: 'NEGOCIO_NO_ENCONTRADO',
        message: 'No se encontró el negocio.',
      });
    }

    const { data: suscripcion, error: subError } = await client
      .from('suscripciones')
      .select('*')
      .eq('negocio_id', id)
      .maybeSingle();
    throwIfSupabaseError(subError);

    let pagos: unknown[] = [];
    if (suscripcion) {
      const { data: pagosData, error: pagosError } = await client
        .from('pagos_suscripcion')
        .select('id, monto, metodo, referencia, periodo_desde, periodo_hasta, created_at, planes(nombre, codigo)')
        .eq('suscripcion_id', suscripcion.id)
        .order('created_at', { ascending: false });
      throwIfSupabaseError(pagosError);
      pagos = pagosData ?? [];
    }

    return { negocio, suscripcion, pagos };
  }

  @Post('negocios/:id/pagos')
  @ApiOperation({ summary: 'Registrar pago manual y renovar suscripción' })
  async registrarPago(
    @Param('id') id: string,
    @Body() dto: RegistrarPagoDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('sa_registrar_pago_y_renovar', {
        p_negocio_id: id,
        p_plan_id: dto.planId,
        p_monto: dto.monto,
        p_metodo: dto.metodo,
        p_referencia: dto.referencia ?? undefined,
      });
    throwIfSupabaseError(error);
    return data;
  }

  @Patch('negocios/:id/suscripcion')
  @ApiOperation({ summary: 'Cambiar estado de suscripción de un negocio' })
  async cambiarEstadoSuscripcion(
    @Param('id') id: string,
    @Body() dto: CambiarEstadoSuscripcionDto,
    @AccessToken() token: string,
  ) {
    const { error } = await this.supabase
      .getUserClient(token)
      .rpc('sa_cambiar_estado_suscripcion', {
        p_negocio_id: id,
        p_estado: dto.estado,
        p_notas: dto.notas ?? undefined,
      });
    throwIfSupabaseError(error);
    return { ok: true };
  }

  @Patch('negocios/:id/activo')
  @ApiOperation({ summary: 'Activar o desactivar manualmente un negocio' })
  async cambiarActivo(
    @Param('id') id: string,
    @Body() dto: CambiarActivoDto,
    @AccessToken() token: string,
  ) {
    const { error } = await this.supabase
      .getUserClient(token)
      .rpc('sa_cambiar_activo_negocio', { p_negocio_id: id, p_activo: dto.activo });
    throwIfSupabaseError(error);
    return { ok: true };
  }
}
