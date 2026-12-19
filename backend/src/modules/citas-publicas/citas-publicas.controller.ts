import { Body, Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Public } from '../../common/decorators/public.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';

class CancelarCitaDto {
  @ApiPropertyOptional({ example: 'No podré asistir por un imprevisto' })
  @IsOptional()
  @IsString()
  @MaxLength(200)
  motivo?: string;
}

@ApiTags('Citas por Token')
@Public()
@Controller('citas/token')
export class CitasPublicasController {
  constructor(private readonly supabase: SupabaseService) {}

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
}
