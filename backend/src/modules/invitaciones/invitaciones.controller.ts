import { Controller, Get, NotFoundException, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessToken } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import { SupabaseService } from '../../config/supabase.service';

@ApiTags('Invitaciones de Equipo')
@Controller('invitaciones')
export class InvitacionesController {
  constructor(private readonly supabase: SupabaseService) {}

  @Public()
  @Get(':token')
  @ApiOperation({ summary: 'Consultar datos públicos de una invitación por token' })
  async getByToken(@Param('token') token: string) {
    const { data, error } = await this.supabase
      .getAnonClient()
      .rpc('obtener_invitacion_por_token', { p_token: token });

    throwIfSupabaseError(error);
    if (!data) {
      throw new NotFoundException({
        code: 'INVITACION_INVALIDA',
        message: 'Esta invitación no existe o fue revocada.',
      });
    }
    return data;
  }

  @ApiBearerAuth()
  @Post(':token/aceptar')
  @ApiOperation({ summary: 'Aceptar una invitación y vincular cuenta como profesional' })
  async accept(@Param('token') token: string, @AccessToken() accessToken: string) {
    const { data, error } = await this.supabase
      .getUserClient(accessToken)
      .rpc('aceptar_invitacion_profesional', { p_token: token });

    throwIfSupabaseError(error);
    return data;
  }
}
