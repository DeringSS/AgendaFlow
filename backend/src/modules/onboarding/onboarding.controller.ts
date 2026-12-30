import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { AccessToken } from '../../common/decorators/current-user.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';

class RegistrarNegocioDto {
  @ApiProperty({ example: 'Barbería El Patrón' })
  @IsString()
  @MinLength(2)
  @MaxLength(80)
  nombre: string;

  @ApiProperty({ example: 'barberia-el-patron' })
  @IsString()
  @MinLength(3)
  @MaxLength(50)
  slug: string;

  @ApiPropertyOptional({ example: '+50688881111' })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  whatsapp?: string;

  @ApiPropertyOptional({ example: 'Carlos Méndez' })
  @IsOptional()
  @IsString()
  @MaxLength(80)
  nombreProfesional?: string;
}

@ApiTags('Onboarding')
@ApiBearerAuth()
@Controller('onboarding')
export class OnboardingController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get('slug/:slug')
  @ApiOperation({ summary: 'Verificar disponibilidad de slug en vivo' })
  async verificarSlug(@Param('slug') slug: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('verificar_slug', { p_slug: slug });

    throwIfSupabaseError(error);
    return data;
  }

  @Post('negocio')
  @ApiOperation({ summary: 'Crear negocio con owner, trial de 14 días y profesional inicial' })
  async registrarNegocio(@Body() dto: RegistrarNegocioDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('registrar_negocio', {
        p_nombre: dto.nombre,
        p_slug: dto.slug,
        p_whatsapp: dto.whatsapp ?? undefined,
        p_nombre_profesional: dto.nombreProfesional ?? undefined,
      });

    throwIfSupabaseError(error);
    return { negocioId: data };
  }

  @Post('sucursal')
  @ApiOperation({ summary: 'Crear una nueva sucursal para un owner existente' })
  async crearSucursal(@Body() dto: RegistrarNegocioDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('crear_sucursal', {
        p_nombre: dto.nombre,
        p_slug: dto.slug,
        p_whatsapp: dto.whatsapp ?? undefined,
        p_nombre_profesional: dto.nombreProfesional ?? undefined,
      });

    throwIfSupabaseError(error);
    return { negocioId: data };
  }
}
