import { Body, Controller, Get, NotFoundException, Param, Post, Query } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import {
  CrearCitaPublicaDto,
  DiasDisponiblesQueryDto,
  HorasDisponiblesQueryDto,
  UnirseListaEsperaDto,
} from './dto/portal.dto';

@ApiTags('Portal Público')
@Public()
@Controller('portal')
export class PortalController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get(':slug')
  @ApiOperation({ summary: 'Obtener portal público aislado de un negocio por slug' })
  async getPortal(@Param('slug') slug: string) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('obtener_portal', { p_slug: slug });

    throwIfSupabaseError(error);
    if (!data) {
      throw new NotFoundException({
        code: 'NEGOCIO_NO_ENCONTRADO',
        message: 'No encontramos el negocio solicitado.',
      });
    }
    return data;
  }

  @Get(':slug/dias')
  @ApiOperation({ summary: 'Obtener días con al menos un horario disponible' })
  async getDias(@Param('slug') slug: string, @Query() query: DiasDisponiblesQueryDto) {
    const { data, error } = await this.supabase.getAnonClient().rpc('obtener_dias_disponibles', {
      p_slug: slug,
      p_servicio_id: query.servicioId,
      p_desde: query.desde,
      p_hasta: query.hasta,
      p_profesional_id: query.profesionalId ?? undefined,
    });

    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Get(':slug/horas')
  @ApiOperation({ summary: 'Obtener horas libres para una fecha y servicio' })
  async getHoras(@Param('slug') slug: string, @Query() query: HorasDisponiblesQueryDto) {
    const { data, error } = await this.supabase.getAnonClient().rpc('obtener_horas_disponibles', {
      p_slug: slug,
      p_servicio_id: query.servicioId,
      p_fecha: query.fecha,
      p_profesional_id: query.profesionalId ?? undefined,
    });

    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post(':slug/citas')
  @ApiOperation({ summary: 'Crear reserva pública sin cuenta (anti-doble-reserva atómica)' })
  async crearCita(@Param('slug') slug: string, @Body() dto: CrearCitaPublicaDto) {
    const { data, error } = await this.supabase.getAnonClient().rpc('crear_cita_publica', {
      p_slug: slug,
      p_servicio_id: dto.servicioId,
      p_inicio: dto.inicio,
      p_nombre: dto.nombre,
      p_whatsapp: dto.whatsapp,
      p_profesional_id: dto.profesionalId ?? undefined,
      p_notas: dto.notas ?? undefined,
    });

    throwIfSupabaseError(error);
    return data;
  }

  @Post(':slug/lista-espera')
  @ApiOperation({ summary: 'Anotar cliente en lista de espera para una fecha sin cupos' })
  async unirseListaEspera(@Param('slug') slug: string, @Body() dto: UnirseListaEsperaDto) {
    const { data, error } = await this.supabase.getAnonClient().rpc('unirse_lista_espera', {
      p_slug: slug,
      p_servicio_id: dto.servicioId,
      p_fecha: dto.fecha,
      p_nombre: dto.nombre,
      p_whatsapp: dto.whatsapp,
      p_profesional_id: dto.profesionalId ?? undefined,
      p_email: dto.email ?? undefined,
      p_notas: dto.notas ?? undefined,
    });

    throwIfSupabaseError(error);
    return data;
  }
}
