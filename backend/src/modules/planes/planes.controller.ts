import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';

@ApiTags('Planes')
@Controller('planes')
export class PlanesController {
  constructor(private readonly supabase: SupabaseService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: 'Listar planes de suscripción activos' })
  async listActive() {
    const { data, error } = await this.supabase
      .getAnonClient()
      .from('planes')
      .select('id, codigo, nombre, precio, moneda, duracion_dias, max_profesionales, tier, ciclo, features')
      .eq('activo', true)
      .order('precio', { ascending: true });

    throwIfSupabaseError(error);
    return data ?? [];
  }
}
