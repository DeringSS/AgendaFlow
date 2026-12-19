import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { IS_PUBLIC_KEY } from '../decorators/public.decorator';
import { SupabaseService } from '../../config/supabase.service';

@Injectable()
export class SupabaseAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly supabase: SupabaseService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);

    if (isPublic) return true;

    const request = context.switchToHttp().getRequest();
    const authHeader: string | undefined = request.headers.authorization;

    if (!authHeader?.startsWith('Bearer ')) {
      throw new UnauthorizedException({
        code: 'NO_AUTENTICADO',
        message: 'Token de autenticación requerido.',
      });
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new UnauthorizedException({
        code: 'NO_AUTENTICADO',
        message: 'Token de autenticación inválido.',
      });
    }

    const { data, error } = await this.supabase.getAnonClient().auth.getUser(token);
    if (error || !data.user) {
      throw new UnauthorizedException({
        code: 'NO_AUTENTICADO',
        message: 'Sesión inválida o expirada.',
      });
    }

    request.user = data.user;
    request.accessToken = token;
    return true;
  }
}
