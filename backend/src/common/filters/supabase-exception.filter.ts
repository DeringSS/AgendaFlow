import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';

const DOMAIN_ERRORS: Record<string, { status: number; message: string }> = {
  HORARIO_NO_DISPONIBLE: {
    status: HttpStatus.CONFLICT,
    message: 'Ese horario ya no está disponible. Elegí otra hora libre.',
  },
  NEGOCIO_NO_DISPONIBLE: {
    status: HttpStatus.FORBIDDEN,
    message: 'Las reservas para este negocio no están disponibles en este momento.',
  },
  SERVICIO_NO_DISPONIBLE: {
    status: HttpStatus.NOT_FOUND,
    message: 'El servicio seleccionado ya no está disponible.',
  },
  PROFESIONAL_NO_DISPONIBLE: {
    status: HttpStatus.NOT_FOUND,
    message: 'El profesional seleccionado no está disponible.',
  },
  LIMITE_CITAS_ALCANZADO: {
    status: HttpStatus.TOO_MANY_REQUESTS,
    message: 'Ya alcanzaste el máximo de 3 citas futuras activas en este negocio.',
  },
  LIMITE_PROFESIONALES_ALCANZADO: {
    status: HttpStatus.CONFLICT,
    message:
      'Alcanzaste el límite de profesionales activos de tu plan. Actualizá tu plan o desactivá otro profesional.',
  },
  DATOS_INVALIDOS: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Revisá los datos ingresados e intentá de nuevo.',
  },
  CITA_NO_ENCONTRADA: {
    status: HttpStatus.NOT_FOUND,
    message: 'No encontramos la cita solicitada.',
  },
  CITA_NO_CANCELABLE: {
    status: HttpStatus.CONFLICT,
    message: 'Esta cita ya no puede cancelarse.',
  },
  CITA_NO_REPROGRAMABLE: {
    status: HttpStatus.CONFLICT,
    message: 'Esta cita ya no puede reprogramarse.',
  },
  FUERA_DE_PLAZO_CANCELACION: {
    status: HttpStatus.BAD_REQUEST,
    message: 'El plazo límite para cancelar esta cita ya pasó.',
  },
  FUERA_DE_PLAZO_REPROGRAMACION: {
    status: HttpStatus.BAD_REQUEST,
    message: 'El plazo límite para reprogramar esta cita ya pasó.',
  },
  LIMITE_REPROGRAMACIONES_ALCANZADO: {
    status: HttpStatus.CONFLICT,
    message: 'Esta cita ya alcanzó el máximo de 3 reprogramaciones en línea.',
  },
  INVITACION_INVALIDA: {
    status: HttpStatus.NOT_FOUND,
    message: 'Esta invitación no existe, ya fue usada o fue revocada.',
  },
  INVITACION_EXPIRADA: {
    status: HttpStatus.GONE,
    message: 'Esta invitación expiró. Pedile al dueño del negocio que te envíe una nueva.',
  },
  PROFESIONAL_YA_VINCULADO: {
    status: HttpStatus.CONFLICT,
    message: 'Este profesional ya tiene una cuenta de acceso vinculada.',
  },
  YA_EN_LISTA_ESPERA: {
    status: HttpStatus.CONFLICT,
    message: 'Ya estás anotado en la lista de espera para ese servicio y fecha.',
  },
  CITA_NO_RESENABLE: {
    status: HttpStatus.CONFLICT,
    message: 'Solo se pueden reseñar citas marcadas como completadas.',
  },
  RESENA_YA_EXISTE: {
    status: HttpStatus.CONFLICT,
    message: 'Ya enviaste una reseña para esta cita.',
  },
  PAGO_NO_REQUERIDO: {
    status: HttpStatus.BAD_REQUEST,
    message: 'Esta cita no requiere pago de adelanto.',
  },
  PAGO_EXPIRADO: {
    status: HttpStatus.GONE,
    message: 'El plazo para pagar el adelanto de esta cita expiró.',
  },
  ADELANTO_YA_PAGADO: {
    status: HttpStatus.CONFLICT,
    message: 'El adelanto de esta cita ya fue pagado.',
  },
  PLAN_NO_INCLUYE_FUNCION: {
    status: HttpStatus.FORBIDDEN,
    message: 'Tu plan actual no incluye esta función. Mejorá tu plan en Suscripción para habilitarla.',
  },
  DOWNGRADE_EXCEDE_PROFESIONALES: {
    status: HttpStatus.CONFLICT,
    message:
      'Tenés más profesionales activos que el límite del plan elegido. Desactivá los excedentes antes de cambiar de plan.',
  },
  SLUG_NO_DISPONIBLE: {
    status: HttpStatus.CONFLICT,
    message: 'Ese enlace ya está en uso. Probá con otro.',
  },
  YA_TIENE_NEGOCIO: {
    status: HttpStatus.CONFLICT,
    message: 'Tu cuenta ya tiene un negocio registrado.',
  },
  INTERVALOS_SOLAPADOS: {
    status: HttpStatus.CONFLICT,
    message: 'Hay horarios que se traslapan en el mismo día.',
  },
  INTERVALO_INVALIDO: {
    status: HttpStatus.BAD_REQUEST,
    message: 'La hora de fin debe ser posterior a la hora de inicio.',
  },
  HORARIO_BLOQUEADO: {
    status: HttpStatus.CONFLICT,
    message: 'Ese espacio coincide con un bloqueo de horario.',
  },
  TRANSICION_INVALIDA: {
    status: HttpStatus.CONFLICT,
    message: 'No se puede cambiar la cita a ese estado.',
  },
  NO_AUTORIZADO: {
    status: HttpStatus.FORBIDDEN,
    message: 'No tenés permiso para realizar esta acción.',
  },
  NO_AUTENTICADO: {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Iniciá sesión para continuar.',
  },
  ZONA_HORARIA_INVALIDA: {
    status: HttpStatus.BAD_REQUEST,
    message: 'La zona horaria indicada no es válida.',
  },
  SUSCRIPCION_NO_ENCONTRADA: {
    status: HttpStatus.NOT_FOUND,
    message: 'No se encontró la suscripción del negocio.',
  },
  PLAN_NO_ENCONTRADO: {
    status: HttpStatus.NOT_FOUND,
    message: 'El plan seleccionado no existe.',
  },
  NEGOCIO_NO_ENCONTRADO: {
    status: HttpStatus.NOT_FOUND,
    message: 'No se encontró el negocio.',
  },
  'Invalid login credentials': {
    status: HttpStatus.UNAUTHORIZED,
    message: 'Correo o contraseña incorrectos.',
  },
  'User already registered': {
    status: HttpStatus.CONFLICT,
    message: 'Ya existe una cuenta con ese correo.',
  },
};

export class SupabaseDomainException extends Error {
  constructor(
    public readonly rawError: { message?: string; code?: string } | string,
  ) {
    super(typeof rawError === 'string' ? rawError : rawError?.message ?? 'DATABASE_ERROR');
  }
}

export function throwIfSupabaseError(error: { message?: string; code?: string } | null): void {
  if (error) {
    throw new SupabaseDomainException(error);
  }
}

@Catch()
export class SupabaseExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(SupabaseExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body !== null) {
        res.status(status).json({ statusCode: status, ...body });
      } else {
        res.status(status).json({ statusCode: status, message: body });
      }
      return;
    }

    const rawMessage =
      exception instanceof SupabaseDomainException
        ? exception.message
        : exception instanceof Error
          ? exception.message
          : '';

    const rawCode =
      exception instanceof SupabaseDomainException && typeof exception.rawError === 'object'
        ? exception.rawError?.code
        : undefined;

    for (const [key, mapped] of Object.entries(DOMAIN_ERRORS)) {
      if (rawMessage.includes(key)) {
        res.status(mapped.status).json({
          statusCode: mapped.status,
          code: key,
          message: mapped.message,
        });
        return;
      }
    }

    if (rawCode === '42501') {
      res.status(HttpStatus.FORBIDDEN).json({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'NO_AUTORIZADO',
        message: 'No tenés permiso para realizar esta acción.',
      });
      return;
    }

    if (rawCode === '23505') {
      res.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'CONFLICTO_DUPLICADO',
        message: 'Ya existe un registro con esos datos.',
      });
      return;
    }

    if (rawCode === '23P01') {
      res.status(HttpStatus.CONFLICT).json({
        statusCode: HttpStatus.CONFLICT,
        code: 'HORARIO_NO_DISPONIBLE',
        message: 'Ese horario ya está ocupado o se traslapa con otro.',
      });
      return;
    }

    this.logger.error(rawMessage || 'Unhandled error', exception instanceof Error ? exception.stack : undefined);
    res.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      code: 'INTERNAL_ERROR',
      message: 'Ocurrió un error interno en el servidor.',
    });
  }
}
