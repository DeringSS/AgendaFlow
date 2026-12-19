import 'reflect-metadata';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { SupabaseExceptionFilter } from './common/filters/supabase-exception.filter';

async function bootstrap() {
  // rawBody: true preserva el Buffer exacto para verificación HMAC-SHA256 de webhooks (Capa 2)
  const app = await NestFactory.create(AppModule, { rawBody: true });
  const config = app.get(ConfigService);

  const port = config.get<number>('PORT', 3000);
  const frontendUrl = config.get<string>('FRONTEND_URL', 'http://localhost:4200');

  app.setGlobalPrefix('api');
  // Capa 10: cabeceras de seguridad + HSTS estricto
  app.use(
    helmet({
      hsts: {
        maxAge: 31_536_000,
        includeSubDomains: true,
      },
    }),
  );
  app.enableCors({
    origin: frontendUrl.split(',').map((origin) => origin.trim().replace(/\/+$/, '')),
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalFilters(new SupabaseExceptionFilter());

  const swaggerConfig = new DocumentBuilder()
    .setTitle('AgendaFlow API')
    .setDescription(
      'API REST multi-tenant de AgendaFlow construida con NestJS y Supabase PostgreSQL (preservando RLS y RPCs por request, con billing seguro de 10 capas).',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  await app.listen(port, '0.0.0.0');
  Logger.log(`AgendaFlow API running on http://localhost:${port}/api`, 'Bootstrap');
  Logger.log(`Swagger docs available on http://localhost:${port}/api/docs`, 'Bootstrap');
}

void bootstrap();
