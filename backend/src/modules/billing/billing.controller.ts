import {
  Body,
  Controller,
  Get,
  Headers,
  Post,
  Query,
  Req,
  type RawBodyRequest,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { User } from '@supabase/supabase-js';
import type { Request } from 'express';
import { AccessToken, CurrentUser } from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { BillingService } from './billing.service';
import { CreateCheckoutDto, CreatePortalDto } from './dto/billing.dto';

function clientIp(req: Request): string {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string') return fwd.split(',')[0].trim();
  return req.ip ?? 'unknown';
}

@ApiTags('Billing (10 Capas de Seguridad)')
@Controller('billing')
export class BillingController {
  constructor(private readonly billingService: BillingService) {}

  @Get('status')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar pasarela activa y si está configurada' })
  status() {
    return this.billingService.getStatus();
  }

  @Post('checkout')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Iniciar Checkout alojado PCI SAQ A (precio leído desde BD)' })
  checkout(
    @Body() dto: CreateCheckoutDto,
    @CurrentUser() user: User,
    @AccessToken() token: string,
    @Req() req: Request,
  ) {
    return this.billingService.createCheckout(dto.negocioId, dto.planId, user, token, clientIp(req));
  }

  @Post('portal')
  @ApiBearerAuth()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @ApiOperation({ summary: 'Abrir Customer Portal externo del proveedor para tarjeta/facturas/cancelar (si aplica)' })
  portal(
    @Body() dto: CreatePortalDto,
    @CurrentUser() user: User,
    @AccessToken() token: string,
    @Req() req: Request,
  ) {
    return this.billingService.createPortal(dto.negocioId, user, token, clientIp(req));
  }

  @Public()
  @Post('webhook/onvo')
  @ApiOperation({ summary: 'Webhook firmado HMAC-SHA256 de ONVO Pay (requiere rawBody)' })
  onvoWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-onvo-signature') signature: string | undefined,
    @Headers('x-onvo-event-id') eventId: string | undefined,
  ) {
    return this.billingService.handleWebhook('onvo', req.rawBody, signature, clientIp(req), eventId);
  }

  @Public()
  @Post('webhook/stripe')
  @ApiOperation({ summary: 'Webhook firmado HMAC-SHA256 de Stripe (requiere rawBody)' })
  stripeWebhook(
    @Req() req: RawBodyRequest<Request>,
    @Headers('stripe-signature') signature: string | undefined,
  ) {
    return this.billingService.handleWebhook('stripe', req.rawBody, signature, clientIp(req));
  }

  @Get('audit')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Consultar bitácora inmutable de auditoría de pagos' })
  audit(@AccessToken() token: string, @Query('negocioId') negocioId?: string) {
    return this.billingService.listAuditLog(token, negocioId);
  }
}
