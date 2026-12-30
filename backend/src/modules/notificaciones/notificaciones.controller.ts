import { timingSafeEqual } from 'crypto';
import { Controller, Headers, Post, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';
import { NotificacionesService } from './notificaciones.service';

@ApiTags('Notificaciones')
@Controller('notificaciones')
export class NotificacionesController {
  constructor(
    private readonly notificaciones: NotificacionesService,
    private readonly config: ConfigService,
  ) {}

  @Public()
  @Post('procesar')
  @ApiOperation({ summary: 'Disparador protegido por CRON_SECRET para recordatorios y waitlist' })
  async procesar(@Headers('x-cron-secret') secret: string | undefined) {
    const expected = this.config.get<string>('CRON_SECRET')?.trim();
    if (!expected || !secret) {
      throw new UnauthorizedException({
        code: 'NO_AUTORIZADO',
        message: 'Token de tarea programada inválido.',
      });
    }

    const a = Buffer.from(secret);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      throw new UnauthorizedException({
        code: 'NO_AUTORIZADO',
        message: 'Token de tarea programada inválido.',
      });
    }

    return this.notificaciones.procesarRecordatoriosPendientes();
  }
}
