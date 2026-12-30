import { Body, Controller, Delete, Get, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AccessToken } from '../../common/decorators/current-user.decorator';
import { SupabaseService } from '../../config/supabase.service';
import { throwIfSupabaseError } from '../../common/filters/supabase-exception.filter';
import type { Json } from '../../common/types/database.types';
import {
  ActualizarClienteDto,
  ActualizarEstadoListaEsperaDto,
  ActualizarNegocioDto,
  ActualizarProfesionalDto,
  ActualizarResenaDto,
  ActualizarServicioDto,
  AsignarServiciosDto,
  BloqueoDto,
  CambiarEstadoCitaDto,
  CrearCitaManualDto,
  CrearInvitacionDto,
  GuardarHorarioDto,
  ProfesionalDto,
  ServicioDto,
} from './dto/panel.dto';

@ApiTags('Panel del Negocio')
@ApiBearerAuth()
@Controller('panel')
export class PanelController {
  constructor(private readonly supabase: SupabaseService) {}

  @Get('resumen')
  @ApiOperation({ summary: 'Resumen de métricas del día para el panel' })
  async resumen(
    @Query('negocioId') negocioId: string,
    @Query('fecha') fecha: string,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('resumen_panel', { p_negocio_id: negocioId, p_fecha: fecha });

    throwIfSupabaseError(error);
    return data;
  }

  @Get('reportes')
  @ApiOperation({ summary: 'Reportes agregados por rango de fechas para el panel' })
  async reportes(
    @Query('negocioId') negocioId: string,
    @Query('desde') desde: string,
    @Query('hasta') hasta: string,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('reporte_panel', {
        p_negocio_id: negocioId,
        p_desde: desde,
        p_hasta: hasta,
      });

    throwIfSupabaseError(error);
    return data;
  }

  @Get('citas')
  @ApiOperation({ summary: 'Listar citas del negocio (filtrable por rango de fechas)' })
  async listarCitas(
    @Query('negocioId') negocioId: string,
    @Query('desde') desde: string | undefined,
    @Query('hasta') hasta: string | undefined,
    @AccessToken() token: string,
  ) {
    let query = this.supabase
      .getUserClient(token)
      .from('citas')
      .select(
        'id, inicio_ts, fin_ts, ocupado_hasta, estado, origen, servicio_nombre_snapshot, duracion_congelada, precio_congelado, adelanto_requerido, adelanto_pagado, expira_pago_en, notas_cliente, notas_internas, clientes(id, nombre, whatsapp), profesionales(id, nombre)',
      )
      .eq('negocio_id', negocioId)
      .order('inicio_ts', { ascending: true });

    if (desde) query = query.gte('inicio_ts', desde);
    if (hasta) query = query.lte('inicio_ts', hasta);

    const { data, error } = await query.limit(100);
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post('citas')
  @ApiOperation({ summary: 'Crear una cita manual desde el panel' })
  async crearCitaManual(@Body() dto: CrearCitaManualDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase.getUserClient(token).rpc('crear_cita_manual', {
      p_negocio_id: dto.negocioId,
      p_servicio_id: dto.servicioId,
      p_profesional_id: dto.profesionalId,
      p_inicio: dto.inicio,
      p_cliente_nombre: dto.clienteNombre,
      p_cliente_whatsapp: dto.clienteWhatsapp,
      p_notas_internas: dto.notasInternas ?? undefined,
    });
    throwIfSupabaseError(error);
    return { citaId: data };
  }

  @Patch('citas/:id/estado')
  @ApiOperation({ summary: 'Cambiar estado de una cita (máquina de estados validada)' })
  async cambiarEstadoCita(
    @Param('id') id: string,
    @Body() dto: CambiarEstadoCitaDto,
    @AccessToken() token: string,
  ) {
    const { error } = await this.supabase.getUserClient(token).rpc('cambiar_estado_cita', {
      p_cita_id: id,
      p_estado: dto.estado,
      p_motivo: dto.motivo ?? undefined,
    });
    throwIfSupabaseError(error);
    return { ok: true };
  }

  // ---- Servicios ----
  @Get('servicios')
  @ApiOperation({ summary: 'Listar servicios del negocio' })
  async listarServicios(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('servicios')
      .select('*')
      .eq('negocio_id', negocioId)
      .order('orden', { ascending: true })
      .order('nombre', { ascending: true });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post('servicios')
  @ApiOperation({ summary: 'Crear un servicio' })
  async crearServicio(@Body() dto: ServicioDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('servicios')
      .insert({
        negocio_id: dto.negocioId,
        nombre: dto.nombre,
        descripcion: dto.descripcion ?? null,
        duracion_min: dto.duracionMin,
        buffer_min: dto.bufferMin ?? 0,
        precio: dto.precio,
        orden: dto.orden ?? 0,
        activo: dto.activo ?? true,
        requiere_adelanto: dto.requiereAdelanto ?? false,
        adelanto_tipo: dto.adelantoTipo ?? 'fijo',
        adelanto_valor: dto.adelantoValor ?? 0,
      })
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Patch('servicios/:id')
  @ApiOperation({ summary: 'Actualizar un servicio' })
  async actualizarServicio(
    @Param('id') id: string,
    @Body() dto: ActualizarServicioDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('servicios')
      .update({
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.descripcion !== undefined ? { descripcion: dto.descripcion } : {}),
        ...(dto.duracionMin !== undefined ? { duracion_min: dto.duracionMin } : {}),
        ...(dto.bufferMin !== undefined ? { buffer_min: dto.bufferMin } : {}),
        ...(dto.precio !== undefined ? { precio: dto.precio } : {}),
        ...(dto.orden !== undefined ? { orden: dto.orden } : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
        ...(dto.requiereAdelanto !== undefined ? { requiere_adelanto: dto.requiereAdelanto } : {}),
        ...(dto.adelantoTipo !== undefined ? { adelanto_tipo: dto.adelantoTipo } : {}),
        ...(dto.adelantoValor !== undefined ? { adelanto_valor: dto.adelantoValor } : {}),
      })
      .eq('id', id)
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Delete('servicios/:id')
  @ApiOperation({ summary: 'Eliminar un servicio' })
  async eliminarServicio(@Param('id') id: string, @AccessToken() token: string) {
    const { error } = await this.supabase.getUserClient(token).from('servicios').delete().eq('id', id);
    throwIfSupabaseError(error);
    return { ok: true };
  }

  // ---- Profesionales ----
  @Get('profesionales')
  @ApiOperation({ summary: 'Listar profesionales del negocio con sus servicios asignados' })
  async listarProfesionales(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('profesionales')
      .select('*, profesional_servicios(servicio_id)')
      .eq('negocio_id', negocioId)
      .order('orden', { ascending: true });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post('profesionales')
  @ApiOperation({ summary: 'Crear un profesional' })
  async crearProfesional(@Body() dto: ProfesionalDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('profesionales')
      .insert({
        negocio_id: dto.negocioId,
        nombre: dto.nombre,
        bio: dto.bio ?? null,
        activo: dto.activo ?? true,
      })
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Patch('profesionales/:id')
  @ApiOperation({ summary: 'Actualizar un profesional' })
  async actualizarProfesional(
    @Param('id') id: string,
    @Body() dto: ActualizarProfesionalDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('profesionales')
      .update({
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.bio !== undefined ? { bio: dto.bio } : {}),
        ...(dto.orden !== undefined ? { orden: dto.orden } : {}),
        ...(dto.activo !== undefined ? { activo: dto.activo } : {}),
      })
      .eq('id', id)
      .select('*, profesional_servicios(servicio_id)')
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Delete('profesionales/:id')
  @ApiOperation({ summary: 'Eliminar un profesional' })
  async eliminarProfesional(@Param('id') id: string, @AccessToken() token: string) {
    const { error } = await this.supabase
      .getUserClient(token)
      .from('profesionales')
      .delete()
      .eq('id', id);
    throwIfSupabaseError(error);
    return { ok: true };
  }

  @Put('profesionales/:id/servicios')
  @ApiOperation({ summary: 'Reemplazar servicios asignados a un profesional' })
  async asignarServicios(
    @Param('id') id: string,
    @Body() dto: AsignarServiciosDto,
    @AccessToken() token: string,
  ) {
    const client = this.supabase.getUserClient(token);
    const { error: delError } = await client
      .from('profesional_servicios')
      .delete()
      .eq('profesional_id', id)
      .eq('negocio_id', dto.negocioId);
    throwIfSupabaseError(delError);

    if (dto.servicioIds.length > 0) {
      const { error: insError } = await client.from('profesional_servicios').insert(
        dto.servicioIds.map((servicioId) => ({
          negocio_id: dto.negocioId,
          profesional_id: id,
          servicio_id: servicioId,
        })),
      );
      throwIfSupabaseError(insError);
    }
    return { ok: true };
  }

  // ---- Horarios y Bloqueos ----
  @Get('horarios')
  @ApiOperation({ summary: 'Listar horarios laborales de un profesional' })
  async listarHorarios(@Query('profesionalId') profesionalId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('horarios_laborales')
      .select('*')
      .eq('profesional_id', profesionalId)
      .order('dia_semana', { ascending: true })
      .order('hora_inicio', { ascending: true });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Put('profesionales/:id/horarios')
  @ApiOperation({ summary: 'Reemplazar horario semanal de un profesional' })
  async guardarHorarios(
    @Param('id') id: string,
    @Body() dto: GuardarHorarioDto,
    @AccessToken() token: string,
  ) {
    const { error } = await this.supabase.getUserClient(token).rpc('guardar_horario_semanal', {
      p_profesional_id: id,
      p_intervalos: dto.intervalos as unknown as Json,
    });
    throwIfSupabaseError(error);
    return { ok: true };
  }

  @Get('bloqueos')
  @ApiOperation({ summary: 'Listar bloqueos de horario del negocio' })
  async listarBloqueos(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('bloqueos')
      .select('*')
      .eq('negocio_id', negocioId)
      .order('inicio_ts', { ascending: true });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post('bloqueos')
  @ApiOperation({ summary: 'Crear un bloqueo puntual de horario' })
  async crearBloqueo(@Body() dto: BloqueoDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('bloqueos')
      .insert({
        negocio_id: dto.negocioId,
        profesional_id: dto.profesionalId ?? null,
        inicio_ts: dto.inicioTs,
        fin_ts: dto.finTs,
        motivo: dto.motivo ?? null,
      })
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Delete('bloqueos/:id')
  @ApiOperation({ summary: 'Eliminar un bloqueo de horario' })
  async eliminarBloqueo(@Param('id') id: string, @AccessToken() token: string) {
    const { error } = await this.supabase.getUserClient(token).from('bloqueos').delete().eq('id', id);
    throwIfSupabaseError(error);
    return { ok: true };
  }

  // ---- Clientes & Negocio ----
  @Get('clientes')
  @ApiOperation({ summary: 'Listar clientes del negocio con estadísticas de visitas' })
  async listarClientes(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('listar_clientes_panel', { p_negocio_id: negocioId });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Patch('clientes/:id')
  @ApiOperation({ summary: 'Actualizar datos y notas de un cliente' })
  async actualizarCliente(
    @Param('id') id: string,
    @Body() dto: ActualizarClienteDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('clientes')
      .update({
        ...(dto.nombre !== undefined ? { nombre: dto.nombre } : {}),
        ...(dto.email !== undefined ? { email: dto.email } : {}),
        ...(dto.notas !== undefined ? { notas: dto.notas } : {}),
      })
      .eq('id', id)
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  @Get('pagos')
  @ApiOperation({ summary: 'Listar historial de pagos de la suscripción del negocio' })
  async listarPagos(@Query('suscripcionId') suscripcionId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('pagos_suscripcion')
      .select('id, monto, moneda, metodo, provider, referencia, periodo_desde, periodo_hasta, created_at, planes(nombre, codigo)')
      .eq('suscripcion_id', suscripcionId)
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Patch('negocio/:id')
  @ApiOperation({ summary: 'Actualizar perfil y reglas de reserva del negocio' })
  async actualizarNegocio(
    @Param('id') id: string,
    @Body() dto: ActualizarNegocioDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('negocios')
      .update(dto)
      .eq('id', id)
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  // ---- Invitaciones de equipo (Fase 3) ----
  @Get('invitaciones')
  @ApiOperation({ summary: 'Listar invitaciones de profesionales del negocio' })
  async listarInvitaciones(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('invitaciones_miembro')
      .select('id, negocio_id, profesional_id, email, token, estado, expira_en, created_at, profesionales(id, nombre)')
      .eq('negocio_id', negocioId)
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Post('invitaciones')
  @ApiOperation({ summary: 'Crear una invitación por enlace para un profesional' })
  async crearInvitacion(@Body() dto: CrearInvitacionDto, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('crear_invitacion_profesional', {
        p_negocio_id: dto.negocioId,
        p_profesional_id: dto.profesionalId,
        p_email: dto.email,
      });
    throwIfSupabaseError(error);
    return data;
  }

  @Delete('invitaciones/:id')
  @ApiOperation({ summary: 'Revocar una invitación pendiente' })
  async revocarInvitacion(@Param('id') id: string, @AccessToken() token: string) {
    const { error } = await this.supabase
      .getUserClient(token)
      .from('invitaciones_miembro')
      .update({ estado: 'revocada' })
      .eq('id', id);
    throwIfSupabaseError(error);
    return { ok: true };
  }

  // ---- Lista de espera (Fase 3) ----
  @Get('lista-espera')
  @ApiOperation({ summary: 'Listar clientes en lista de espera del negocio' })
  async listarListaEspera(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('lista_espera')
      .select('id, negocio_id, servicio_id, profesional_id, fecha_deseada, nombre, whatsapp, email, notas, estado, notificado_en, created_at, servicios(id, nombre), profesionales(id, nombre)')
      .eq('negocio_id', negocioId)
      .order('fecha_deseada', { ascending: true })
      .order('created_at', { ascending: true });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Patch('lista-espera/:id')
  @ApiOperation({ summary: 'Actualizar estado de una solicitud de lista de espera' })
  async actualizarEstadoListaEspera(
    @Param('id') id: string,
    @Body() dto: ActualizarEstadoListaEsperaDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('lista_espera')
      .update({ estado: dto.estado })
      .eq('id', id)
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  // ---- Reseñas verificadas (Fase 3) ----
  @Get('resenas')
  @ApiOperation({ summary: 'Listar reseñas verificadas del negocio' })
  async listarResenas(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('resenas')
      .select('id, negocio_id, cita_id, cliente_nombre, calificacion, comentario, visible, created_at, profesionales(id, nombre), servicios(id, nombre)')
      .eq('negocio_id', negocioId)
      .order('created_at', { ascending: false });
    throwIfSupabaseError(error);
    return data ?? [];
  }

  @Patch('resenas/:id')
  @ApiOperation({ summary: 'Mostrar u ocultar una reseña verificada en el portal público' })
  async actualizarResena(
    @Param('id') id: string,
    @Body() dto: ActualizarResenaDto,
    @AccessToken() token: string,
  ) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('resenas')
      .update({ visible: dto.visible })
      .eq('id', id)
      .select()
      .single();
    throwIfSupabaseError(error);
    return data;
  }

  // ---- Recordatorios y notificaciones (Fase 3) ----
  @Get('recordatorios')
  @ApiOperation({ summary: 'Ver próximas citas (48 h) e historial de notificaciones' })
  async listarRecordatorios(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .rpc('listar_recordatorios_panel', { p_negocio_id: negocioId });
    throwIfSupabaseError(error);
    return data;
  }

  @Get('pagos-citas')
  @ApiOperation({ summary: 'Listar adelantos/señas registrados de citas del negocio' })
  async listarPagosCitas(@Query('negocioId') negocioId: string, @AccessToken() token: string) {
    const { data, error } = await this.supabase
      .getUserClient(token)
      .from('pagos_cita')
      .select('id, cita_id, monto, moneda, provider, metodo, provider_payment_intent_id, estado, pagado_en, created_at, citas(servicio_nombre_snapshot, inicio_ts, clientes(nombre))')
      .eq('negocio_id', negocioId)
      .order('created_at', { ascending: false })
      .limit(50);
    throwIfSupabaseError(error);
    return data ?? [];
  }
}
