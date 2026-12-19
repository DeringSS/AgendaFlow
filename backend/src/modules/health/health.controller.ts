import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../../common/decorators/public.decorator';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  @Public()
  @Get()
  @ApiOperation({ summary: 'Verificar estado de la API' })
  check() {
    return {
      status: 'ok',
      service: 'agendaflow-api',
      timestamp: new Date().toISOString(),
    };
  }
}
