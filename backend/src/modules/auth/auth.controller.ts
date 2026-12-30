import { Body, Controller, Get, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { User } from '@supabase/supabase-js';
import { Public } from '../../common/decorators/public.decorator';
import { AccessToken, CurrentUser } from '../../common/decorators/current-user.decorator';
import { AuthService } from './auth.service';
import { DemoLoginDto, LoginDto, RegisterDto } from './dto/auth.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  @ApiOperation({ summary: 'Iniciar sesión con email y contraseña' })
  login(@Body() dto: LoginDto) {
    return this.authService.login(dto);
  }

  @Public()
  @Post('register')
  @ApiOperation({ summary: 'Registrar una nueva cuenta de negocio' })
  register(@Body() dto: RegisterDto) {
    return this.authService.register(dto);
  }

  @Public()
  @Post('demo')
  @ApiOperation({ summary: 'Acceso rápido demo en 1 clic (barbero o superadmin)' })
  demo(@Body() dto: DemoLoginDto) {
    return this.authService.demoLogin(dto);
  }

  @Get('me')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Obtener perfil, rol, negocio y estado de suscripción actual' })
  me(
    @CurrentUser() user: User,
    @AccessToken() token: string,
    @Query('negocioId') negocioId?: string,
  ) {
    return this.authService.getMe(user, token, negocioId);
  }
}
