const ERROR_MESSAGES: Record<string, string> = {
  HORARIO_NO_DISPONIBLE: 'Ese horario ya no está disponible. Elegí otra hora libre.',
  NEGOCIO_NO_DISPONIBLE: 'Las reservas para este negocio no están disponibles en este momento.',
  SERVICIO_NO_DISPONIBLE: 'El servicio seleccionado ya no está disponible.',
  PROFESIONAL_NO_DISPONIBLE: 'El profesional seleccionado no está disponible.',
  LIMITE_CITAS_ALCANZADO: 'Ya alcanzaste el máximo de 3 citas futuras activas en este negocio.',
  DATOS_INVALIDOS: 'Revisá los datos ingresados e intentá de nuevo.',
  CITA_NO_ENCONTRADA: 'No encontramos la cita solicitada.',
  CITA_NO_CANCELABLE: 'Esta cita ya no puede cancelarse.',
  FUERA_DE_PLAZO_CANCELACION: 'El plazo límite para cancelar esta cita ya pasó.',
  SLUG_NO_DISPONIBLE: 'Ese enlace ya está en uso. Probá con otro.',
  YA_TIENE_NEGOCIO: 'Tu cuenta ya tiene un negocio registrado.',
  INTERVALOS_SOLAPADOS: 'Hay horarios que se traslapan en el mismo día.',
  INTERVALO_INVALIDO: 'La hora de fin debe ser posterior a la hora de inicio.',
  HORARIO_BLOQUEADO: 'Ese espacio coincide con un bloqueo de horario.',
  TRANSICION_INVALIDA: 'No se puede cambiar la cita a ese estado.',
  NO_AUTORIZADO: 'No tenés permiso para realizar esta acción.',
  NO_AUTENTICADO: 'Iniciá sesión para continuar.',
  ZONA_HORARIA_INVALIDA: 'La zona horaria indicada no es válida.',
  SUSCRIPCION_NO_ENCONTRADA: 'No se encontró la suscripción del negocio.',
  PLAN_NO_ENCONTRADO: 'El plan seleccionado no existe.',
  NEGOCIO_NO_ENCONTRADO: 'No se encontró el negocio.',
  'Invalid login credentials': 'Correo o contraseña incorrectos.',
  'User already registered': 'Ya existe una cuenta con ese correo.',
};

export function getErrorMessage(error: unknown, fallback = 'Ocurrió un error inesperado.'): string {
  if (!error) return fallback;

  const raw =
    typeof error === 'string'
      ? error
      : error instanceof Error
        ? error.message
        : typeof error === 'object' && 'message' in error && typeof error.message === 'string'
          ? error.message
          : '';

  if (!raw) return fallback;

  for (const [code, message] of Object.entries(ERROR_MESSAGES)) {
    if (raw.includes(code)) return message;
  }

  return raw;
}
