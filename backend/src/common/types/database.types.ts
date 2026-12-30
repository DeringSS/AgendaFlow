export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      billing_audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          event_id: string | null
          id: string
          ip_address: string | null
          metadata: NonNullable<Json>
          negocio_id: string | null
          provider: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          ip_address?: string | null
          metadata?: NonNullable<Json>
          negocio_id?: string | null
          provider: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          event_id?: string | null
          id?: string
          ip_address?: string | null
          metadata?: NonNullable<Json>
          negocio_id?: string | null
          provider?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_audit_log_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      bloqueos: {
        Row: {
          created_at: string
          fin_ts: string
          id: string
          inicio_ts: string
          motivo: string | null
          negocio_id: string
          profesional_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fin_ts: string
          id?: string
          inicio_ts: string
          motivo?: string | null
          negocio_id: string
          profesional_id?: string | null
        }
        Update: {
          created_at?: string
          fin_ts?: string
          id?: string
          inicio_ts?: string
          motivo?: string | null
          negocio_id?: string
          profesional_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bloqueos_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bloqueos_negocio_id_profesional_id_fkey"
            columns: ["negocio_id", "profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["negocio_id", "id"]
          },
        ]
      }
      citas: {
        Row: {
          adelanto_pagado: number
          adelanto_requerido: number
          buffer_congelado: number
          cancelada_en: string | null
          cliente_id: string
          created_at: string
          duracion_congelada: number
          estado: Database["public"]["Enums"]["estado_cita"]
          expira_pago_en: string | null
          fin_ts: string
          id: string
          inicio_ts: string
          motivo_cancelacion: string | null
          negocio_id: string
          notas_cliente: string | null
          notas_internas: string | null
          ocupado_hasta: string
          origen: Database["public"]["Enums"]["origen_cita"]
          precio_congelado: number
          profesional_id: string
          reprogramada_en: string | null
          reprogramaciones_count: number
          servicio_id: string
          servicio_nombre_snapshot: string
          token_acceso: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          adelanto_pagado?: number
          adelanto_requerido?: number
          buffer_congelado?: number
          cancelada_en?: string | null
          cliente_id: string
          created_at?: string
          duracion_congelada: number
          estado?: Database["public"]["Enums"]["estado_cita"]
          expira_pago_en?: string | null
          fin_ts: string
          id?: string
          inicio_ts: string
          motivo_cancelacion?: string | null
          negocio_id: string
          notas_cliente?: string | null
          notas_internas?: string | null
          ocupado_hasta: string
          origen: Database["public"]["Enums"]["origen_cita"]
          precio_congelado: number
          profesional_id: string
          reprogramada_en?: string | null
          reprogramaciones_count?: number
          servicio_id: string
          servicio_nombre_snapshot: string
          token_acceso?: string
          updated_at?: string
        }
        Update: {
          adelanto_pagado?: number
          adelanto_requerido?: number
          buffer_congelado?: number
          cancelada_en?: string | null
          cliente_id?: string
          created_at?: string
          duracion_congelada?: number
          estado?: Database["public"]["Enums"]["estado_cita"]
          expira_pago_en?: string | null
          fin_ts?: string
          id?: string
          inicio_ts?: string
          motivo_cancelacion?: string | null
          negocio_id?: string
          notas_cliente?: string | null
          notas_internas?: string | null
          ocupado_hasta?: string
          origen?: Database["public"]["Enums"]["origen_cita"]
          precio_congelado?: number
          profesional_id?: string
          reprogramada_en?: string | null
          reprogramaciones_count?: number
          servicio_id?: string
          servicio_nombre_snapshot?: string
          token_acceso?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "citas_negocio_id_cliente_id_fkey"
            columns: ["negocio_id", "cliente_id"]
            isOneToOne: false
            referencedRelation: "clientes"
            referencedColumns: ["negocio_id", "id"]
          },
          {
            foreignKeyName: "citas_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "citas_negocio_id_profesional_id_fkey"
            columns: ["negocio_id", "profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["negocio_id", "id"]
          },
          {
            foreignKeyName: "citas_negocio_id_servicio_id_fkey"
            columns: ["negocio_id", "servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios"
            referencedColumns: ["negocio_id", "id"]
          },
        ]
      }
      clientes: {
        Row: {
          created_at: string
          email: string | null
          id: string
          negocio_id: string
          nombre: string
          notas: string | null
          updated_at: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          id?: string
          negocio_id: string
          nombre: string
          notas?: string | null
          updated_at?: string
          whatsapp: string
        }
        Update: {
          created_at?: string
          email?: string | null
          id?: string
          negocio_id?: string
          nombre?: string
          notas?: string | null
          updated_at?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "clientes_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      historial_citas: {
        Row: {
          cambiado_por: string | null
          cita_id: string
          created_at: string
          estado_anterior: Database["public"]["Enums"]["estado_cita"] | null
          estado_nuevo: Database["public"]["Enums"]["estado_cita"]
          id: string
          negocio_id: string
        }
        ComputedFields: never
        Insert: {
          cambiado_por?: string | null
          cita_id: string
          created_at?: string
          estado_anterior?: Database["public"]["Enums"]["estado_cita"] | null
          estado_nuevo: Database["public"]["Enums"]["estado_cita"]
          id?: string
          negocio_id: string
        }
        Update: {
          cambiado_por?: string | null
          cita_id?: string
          created_at?: string
          estado_anterior?: Database["public"]["Enums"]["estado_cita"] | null
          estado_nuevo?: Database["public"]["Enums"]["estado_cita"]
          id?: string
          negocio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "historial_citas_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "historial_citas_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      horarios_laborales: {
        Row: {
          dia_semana: number
          hora_fin: string
          hora_inicio: string
          id: string
          negocio_id: string
          profesional_id: string
        }
        ComputedFields: never
        Insert: {
          dia_semana: number
          hora_fin: string
          hora_inicio: string
          id?: string
          negocio_id: string
          profesional_id: string
        }
        Update: {
          dia_semana?: number
          hora_fin?: string
          hora_inicio?: string
          id?: string
          negocio_id?: string
          profesional_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "horarios_laborales_negocio_id_profesional_id_fkey"
            columns: ["negocio_id", "profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["negocio_id", "id"]
          },
        ]
      }
      invitaciones_miembro: {
        Row: {
          aceptada_en: string | null
          aceptada_por: string | null
          creada_por: string | null
          created_at: string
          email: string
          estado: string
          expira_en: string
          id: string
          negocio_id: string
          profesional_id: string
          token: string
        }
        ComputedFields: never
        Insert: {
          aceptada_en?: string | null
          aceptada_por?: string | null
          creada_por?: string | null
          created_at?: string
          email: string
          estado?: string
          expira_en?: string
          id?: string
          negocio_id: string
          profesional_id: string
          token?: string
        }
        Update: {
          aceptada_en?: string | null
          aceptada_por?: string | null
          creada_por?: string | null
          created_at?: string
          email?: string
          estado?: string
          expira_en?: string
          id?: string
          negocio_id?: string
          profesional_id?: string
          token?: string
        }
        Relationships: [
          {
            foreignKeyName: "invitaciones_miembro_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invitaciones_miembro_profesional_id_fkey"
            columns: ["profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["id"]
          },
        ]
      }
      lista_espera: {
        Row: {
          created_at: string
          email: string | null
          estado: string
          fecha_deseada: string
          id: string
          negocio_id: string
          nombre: string
          notas: string | null
          notificado_en: string | null
          profesional_id: string | null
          servicio_id: string
          whatsapp: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email?: string | null
          estado?: string
          fecha_deseada: string
          id?: string
          negocio_id: string
          nombre: string
          notas?: string | null
          notificado_en?: string | null
          profesional_id?: string | null
          servicio_id: string
          whatsapp: string
        }
        Update: {
          created_at?: string
          email?: string | null
          estado?: string
          fecha_deseada?: string
          id?: string
          negocio_id?: string
          nombre?: string
          notas?: string | null
          notificado_en?: string | null
          profesional_id?: string | null
          servicio_id?: string
          whatsapp?: string
        }
        Relationships: [
          {
            foreignKeyName: "lista_espera_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lista_espera_profesional_id_fkey"
            columns: ["profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lista_espera_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      notificaciones_cita: {
        Row: {
          canal: string
          cita_id: string | null
          created_at: string
          destinatario: string
          enviado_en: string | null
          error_detalle: string | null
          estado: string
          id: string
          lista_espera_id: string | null
          mensaje: string | null
          negocio_id: string
          tipo: string
        }
        ComputedFields: never
        Insert: {
          canal: string
          cita_id?: string | null
          created_at?: string
          destinatario: string
          enviado_en?: string | null
          error_detalle?: string | null
          estado?: string
          id?: string
          lista_espera_id?: string | null
          mensaje?: string | null
          negocio_id: string
          tipo: string
        }
        Update: {
          canal?: string
          cita_id?: string | null
          created_at?: string
          destinatario?: string
          enviado_en?: string | null
          error_detalle?: string | null
          estado?: string
          id?: string
          lista_espera_id?: string | null
          mensaje?: string | null
          negocio_id?: string
          tipo?: string
        }
        Relationships: [
          {
            foreignKeyName: "notificaciones_cita_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificaciones_cita_lista_espera_id_fkey"
            columns: ["lista_espera_id"]
            isOneToOne: false
            referencedRelation: "lista_espera"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "notificaciones_cita_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      resenas: {
        Row: {
          calificacion: number
          cita_id: string
          cliente_nombre: string
          comentario: string | null
          created_at: string
          id: string
          negocio_id: string
          profesional_id: string | null
          servicio_id: string | null
          visible: boolean
        }
        ComputedFields: never
        Insert: {
          calificacion: number
          cita_id: string
          cliente_nombre: string
          comentario?: string | null
          created_at?: string
          id?: string
          negocio_id: string
          profesional_id?: string | null
          servicio_id?: string | null
          visible?: boolean
        }
        Update: {
          calificacion?: number
          cita_id?: string
          cliente_nombre?: string
          comentario?: string | null
          created_at?: string
          id?: string
          negocio_id?: string
          profesional_id?: string | null
          servicio_id?: string | null
          visible?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "resenas_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: true
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_profesional_id_fkey"
            columns: ["profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "resenas_servicio_id_fkey"
            columns: ["servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios"
            referencedColumns: ["id"]
          },
        ]
      }
      miembros_negocio: {
        Row: {
          activo: boolean
          created_at: string
          id: string
          negocio_id: string
          rol: Database["public"]["Enums"]["rol_miembro"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          created_at?: string
          id?: string
          negocio_id: string
          rol?: Database["public"]["Enums"]["rol_miembro"]
          user_id: string
        }
        Update: {
          activo?: boolean
          created_at?: string
          id?: string
          negocio_id?: string
          rol?: Database["public"]["Enums"]["rol_miembro"]
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "miembros_negocio_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      negocios: {
        Row: {
          activo: boolean
          anticipacion_min_horas: number
          cancelacion_limite_horas: number
          color_primario: string
          confirmacion_automatica: boolean
          created_at: string
          descripcion: string | null
          direccion: string | null
          google_maps_url: string | null
          id: string
          instagram: string | null
          intervalo_slots_min: number
          logo_url: string | null
          moneda: string
          nombre: string
          ocultar_branding: boolean
          portada_url: string | null
          slug: string
          telefono: string | null
          updated_at: string
          ventana_reserva_dias: number
          whatsapp: string | null
          zona_horaria: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          anticipacion_min_horas?: number
          cancelacion_limite_horas?: number
          color_primario?: string
          confirmacion_automatica?: boolean
          created_at?: string
          descripcion?: string | null
          direccion?: string | null
          google_maps_url?: string | null
          id?: string
          instagram?: string | null
          intervalo_slots_min?: number
          logo_url?: string | null
          moneda?: string
          nombre: string
          ocultar_branding?: boolean
          portada_url?: string | null
          slug: string
          telefono?: string | null
          updated_at?: string
          ventana_reserva_dias?: number
          whatsapp?: string | null
          zona_horaria?: string
        }
        Update: {
          activo?: boolean
          anticipacion_min_horas?: number
          cancelacion_limite_horas?: number
          color_primario?: string
          confirmacion_automatica?: boolean
          created_at?: string
          descripcion?: string | null
          direccion?: string | null
          google_maps_url?: string | null
          id?: string
          instagram?: string | null
          intervalo_slots_min?: number
          logo_url?: string | null
          moneda?: string
          nombre?: string
          ocultar_branding?: boolean
          portada_url?: string | null
          slug?: string
          telefono?: string | null
          updated_at?: string
          ventana_reserva_dias?: number
          whatsapp?: string | null
          zona_horaria?: string
        }
        Relationships: []
      }
      pagos_cita: {
        Row: {
          cita_id: string
          created_at: string
          estado: string
          id: string
          metodo: string
          moneda: string
          monto: number
          negocio_id: string
          pagado_en: string | null
          provider: string
          provider_payment_intent_id: string | null
        }
        ComputedFields: never
        Insert: {
          cita_id: string
          created_at?: string
          estado?: string
          id?: string
          metodo?: string
          moneda?: string
          monto: number
          negocio_id: string
          pagado_en?: string | null
          provider?: string
          provider_payment_intent_id?: string | null
        }
        Update: {
          cita_id?: string
          created_at?: string
          estado?: string
          id?: string
          metodo?: string
          moneda?: string
          monto?: number
          negocio_id?: string
          pagado_en?: string | null
          provider?: string
          provider_payment_intent_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pagos_cita_cita_id_fkey"
            columns: ["cita_id"]
            isOneToOne: false
            referencedRelation: "citas"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_cita_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      pagos_suscripcion: {
        Row: {
          created_at: string
          id: string
          metodo: string
          moneda: string
          monto: number
          periodo_desde: string
          periodo_hasta: string
          plan_id: string
          provider: string
          provider_event_id: string | null
          provider_payment_intent_id: string | null
          referencia: string | null
          registrado_por: string | null
          suscripcion_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          metodo: string
          moneda?: string
          monto: number
          periodo_desde: string
          periodo_hasta: string
          plan_id: string
          provider?: string
          provider_event_id?: string | null
          provider_payment_intent_id?: string | null
          referencia?: string | null
          registrado_por?: string | null
          suscripcion_id: string
        }
        Update: {
          created_at?: string
          id?: string
          metodo?: string
          moneda?: string
          monto?: number
          periodo_desde?: string
          periodo_hasta?: string
          plan_id?: string
          provider?: string
          provider_event_id?: string | null
          provider_payment_intent_id?: string | null
          referencia?: string | null
          registrado_por?: string | null
          suscripcion_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pagos_suscripcion_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pagos_suscripcion_suscripcion_id_fkey"
            columns: ["suscripcion_id"]
            isOneToOne: false
            referencedRelation: "suscripciones"
            referencedColumns: ["id"]
          },
        ]
      }
      perfiles: {
        Row: {
          created_at: string
          id: string
          nombre_completo: string | null
          telefono: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          nombre_completo?: string | null
          telefono?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          nombre_completo?: string | null
          telefono?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      planes: {
        Row: {
          activo: boolean
          ciclo: string | null
          codigo: string
          created_at: string
          duracion_dias: number
          features: Json
          id: string
          max_profesionales: number | null
          moneda: string
          nombre: string
          precio: number
          stripe_price_id: string | null
          tier: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          ciclo?: string | null
          codigo: string
          created_at?: string
          duracion_dias: number
          features?: Json
          id?: string
          max_profesionales?: number | null
          moneda?: string
          nombre: string
          precio: number
          stripe_price_id?: string | null
          tier?: string | null
        }
        Update: {
          activo?: boolean
          ciclo?: string | null
          codigo?: string
          created_at?: string
          duracion_dias?: number
          features?: Json
          id?: string
          max_profesionales?: number | null
          moneda?: string
          nombre?: string
          precio?: number
          stripe_price_id?: string | null
          tier?: string | null
        }
        Relationships: []
      }
      profesional_servicios: {
        Row: {
          negocio_id: string
          profesional_id: string
          servicio_id: string
        }
        ComputedFields: never
        Insert: {
          negocio_id: string
          profesional_id: string
          servicio_id: string
        }
        Update: {
          negocio_id?: string
          profesional_id?: string
          servicio_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "profesional_servicios_negocio_id_profesional_id_fkey"
            columns: ["negocio_id", "profesional_id"]
            isOneToOne: false
            referencedRelation: "profesionales"
            referencedColumns: ["negocio_id", "id"]
          },
          {
            foreignKeyName: "profesional_servicios_negocio_id_servicio_id_fkey"
            columns: ["negocio_id", "servicio_id"]
            isOneToOne: false
            referencedRelation: "servicios"
            referencedColumns: ["negocio_id", "id"]
          },
        ]
      }
      profesionales: {
        Row: {
          activo: boolean
          bio: string | null
          created_at: string
          foto_url: string | null
          id: string
          negocio_id: string
          nombre: string
          orden: number
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          bio?: string | null
          created_at?: string
          foto_url?: string | null
          id?: string
          negocio_id: string
          nombre: string
          orden?: number
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          activo?: boolean
          bio?: string | null
          created_at?: string
          foto_url?: string | null
          id?: string
          negocio_id?: string
          nombre?: string
          orden?: number
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "profesionales_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      servicios: {
        Row: {
          activo: boolean
          adelanto_tipo: string
          adelanto_valor: number
          buffer_min: number
          created_at: string
          descripcion: string | null
          duracion_min: number
          id: string
          negocio_id: string
          nombre: string
          orden: number
          precio: number
          requiere_adelanto: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activo?: boolean
          adelanto_tipo?: string
          adelanto_valor?: number
          buffer_min?: number
          created_at?: string
          descripcion?: string | null
          duracion_min: number
          id?: string
          negocio_id: string
          nombre: string
          orden?: number
          precio: number
          requiere_adelanto?: boolean
          updated_at?: string
        }
        Update: {
          activo?: boolean
          adelanto_tipo?: string
          adelanto_valor?: number
          buffer_min?: number
          created_at?: string
          descripcion?: string | null
          duracion_min?: number
          id?: string
          negocio_id?: string
          nombre?: string
          orden?: number
          precio?: number
          requiere_adelanto?: boolean
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "servicios_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: false
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
        ]
      }
      super_admins: {
        Row: {
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          user_id?: string
        }
        Relationships: []
      }
      suscripciones: {
        Row: {
          cancel_at_period_end: boolean
          card_brand: string | null
          card_last4: string | null
          created_at: string
          estado: Database["public"]["Enums"]["estado_suscripcion"]
          fecha_fin: string
          fecha_inicio: string
          id: string
          negocio_id: string
          notas: string | null
          plan_id: string | null
          provider: string
          provider_customer_id: string | null
          provider_subscription_id: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          cancel_at_period_end?: boolean
          card_brand?: string | null
          card_last4?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["estado_suscripcion"]
          fecha_fin: string
          fecha_inicio?: string
          id?: string
          negocio_id: string
          notas?: string | null
          plan_id?: string | null
          provider?: string
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          updated_at?: string
        }
        Update: {
          cancel_at_period_end?: boolean
          card_brand?: string | null
          card_last4?: string | null
          created_at?: string
          estado?: Database["public"]["Enums"]["estado_suscripcion"]
          fecha_fin?: string
          fecha_inicio?: string
          id?: string
          negocio_id?: string
          notas?: string | null
          plan_id?: string | null
          provider?: string
          provider_customer_id?: string | null
          provider_subscription_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "suscripciones_negocio_id_fkey"
            columns: ["negocio_id"]
            isOneToOne: true
            referencedRelation: "negocios"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "suscripciones_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "planes"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      aceptar_invitacion_profesional: {
        Args: { p_token: string }
        Returns: Json
      }
      billing_procesar_estado_webhook: {
        Args: {
          p_cancel_at_period_end?: boolean
          p_customer_id: string
          p_event_id: string
          p_event_type: string
          p_ip?: string
          p_motivo?: string
          p_nuevo_estado?: Database["public"]["Enums"]["estado_suscripcion"]
          p_provider: string
          p_subscription_id: string
        }
        Returns: Json
      }
      billing_procesar_pago_webhook: {
        Args: {
          p_card_brand?: string
          p_card_last4?: string
          p_customer_id: string
          p_event_id: string
          p_event_type: string
          p_ip?: string
          p_moneda: string
          p_monto: number
          p_negocio_id: string
          p_payment_intent_id: string
          p_periodo_desde: string
          p_periodo_hasta: string
          p_plan_id: string
          p_provider: string
          p_subscription_id: string
        }
        Returns: Json
      }
      billing_registrar_auditoria: {
        Args: {
          p_action: string
          p_actor_id: string
          p_event_id?: string
          p_ip?: string
          p_metadata?: Json
          p_negocio_id: string
          p_provider: string
        }
        Returns: undefined
      }
      cambiar_estado_cita: {
        Args: {
          p_cita_id: string
          p_estado: Database["public"]["Enums"]["estado_cita"]
          p_motivo?: string
        }
        Returns: undefined
      }
      cancelar_cita_por_token: {
        Args: { p_motivo?: string; p_token: string }
        Returns: Json
      }
      confirmar_pago_cita_webhook: {
        Args: {
          p_cita_id: string
          p_metodo: string
          p_moneda: string
          p_monto: number
          p_negocio_id: string
          p_payment_intent_id: string
        }
        Returns: Json
      }
      crear_cita_manual: {
        Args: {
          p_cliente_nombre: string
          p_cliente_whatsapp: string
          p_inicio: string
          p_negocio_id: string
          p_notas_internas?: string
          p_profesional_id: string
          p_servicio_id: string
        }
        Returns: string
      }
      crear_cita_publica: {
        Args: {
          p_inicio: string
          p_nombre: string
          p_notas?: string
          p_profesional_id?: string
          p_servicio_id: string
          p_slug: string
          p_whatsapp: string
        }
        Returns: Json
      }
      crear_invitacion_profesional: {
        Args: {
          p_email: string
          p_negocio_id: string
          p_profesional_id: string
        }
        Returns: Json
      }
      crear_resena_por_token: {
        Args: {
          p_calificacion: number
          p_comentario?: string
          p_token: string
        }
        Returns: Json
      }
      crear_sucursal: {
        Args: {
          p_nombre: string
          p_nombre_profesional?: string
          p_slug: string
          p_whatsapp?: string
        }
        Returns: string
      }
      guardar_horario_semanal: {
        Args: { p_intervalos: Json; p_profesional_id: string }
        Returns: undefined
      }
      listar_clientes_panel: {
        Args: { p_negocio_id: string }
        Returns: {
          citas_completadas: number
          created_at: string
          dias_sin_visita: number | null
          email: string | null
          id: string
          negocio_id: string
          nombre: string
          notas: string | null
          total_citas: number
          ultima_cita_ts: string | null
          ultimo_servicio: string | null
          whatsapp: string
        }[]
      }
      listar_recordatorios_panel: {
        Args: { p_negocio_id: string }
        Returns: Json
      }
      obtener_cita_pago_interno: {
        Args: { p_token: string }
        Returns: Json
      }
      obtener_cita_por_token: { Args: { p_token: string }; Returns: Json }
      obtener_dias_disponibles: {
        Args: {
          p_desde: string
          p_hasta: string
          p_profesional_id?: string
          p_servicio_id: string
          p_slug: string
        }
        Returns: {
          fecha: string
        }[]
      }
      obtener_horas_disponibles: {
        Args: {
          p_fecha: string
          p_profesional_id?: string
          p_servicio_id: string
          p_slug: string
        }
        Returns: {
          inicio: string
        }[]
      }
      obtener_invitacion_por_token: {
        Args: { p_token: string }
        Returns: Json
      }
      obtener_portal: { Args: { p_slug: string }; Returns: Json }
      obtener_recordatorios_pendientes: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      unirse_lista_espera: {
        Args: {
          p_email?: string
          p_fecha: string
          p_nombre: string
          p_notas?: string
          p_profesional_id?: string
          p_servicio_id: string
          p_slug: string
          p_whatsapp: string
        }
        Returns: Json
      }
      rango_horas_multirange: {
        Args: Record<PropertyKey, never>
        Returns: unknown
      }
      registrar_negocio: {
        Args: {
          p_nombre: string
          p_nombre_profesional?: string
          p_slug: string
          p_whatsapp?: string
        }
        Returns: string
      }
      reporte_panel: {
        Args: { p_desde: string; p_hasta: string; p_negocio_id: string }
        Returns: Json
      }
      reprogramar_cita_por_token: {
        Args: {
          p_nuevo_inicio: string
          p_nuevo_profesional_id?: string
          p_token: string
        }
        Returns: Json
      }
      resumen_panel: {
        Args: { p_fecha: string; p_negocio_id: string }
        Returns: Json
      }
      sa_cambiar_activo_negocio: {
        Args: { p_activo: boolean; p_negocio_id: string }
        Returns: undefined
      }
      sa_cambiar_estado_suscripcion: {
        Args: {
          p_estado: Database["public"]["Enums"]["estado_suscripcion"]
          p_negocio_id: string
          p_notas?: string
        }
        Returns: undefined
      }
      sa_listar_negocios: {
        Args: Record<PropertyKey, never>
        Returns: {
          activo: boolean
          created_at: string
          estado: Database["public"]["Enums"]["estado_suscripcion"]
          fecha_fin: string
          negocio_id: string
          nombre: string
          owner_email: string
          plan_codigo: string
          slug: string
          total_citas: number
        }[]
      }
      sa_metricas: { Args: Record<PropertyKey, never>; Returns: Json }
      sa_registrar_pago_y_renovar: {
        Args: {
          p_metodo: string
          p_monto: number
          p_negocio_id: string
          p_plan_id: string
          p_referencia?: string
        }
        Returns: Json
      }
      verificar_cambio_plan: {
        Args: { p_negocio_id: string; p_plan_id: string }
        Returns: Json
      }
      verificar_slug: { Args: { p_slug: string }; Returns: Json }
    }
    Enums: {
      estado_cita:
        | "pendiente"
        | "pendiente_pago"
        | "confirmada"
        | "completada"
        | "cancelada_cliente"
        | "cancelada_negocio"
        | "no_asistio"
      estado_suscripcion:
        | "trial"
        | "activa"
        | "vencida"
        | "suspendida"
        | "cancelada"
      origen_cita: "portal_publico" | "panel"
      rol_miembro: "owner" | "admin" | "profesional"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      estado_cita: [
        "pendiente",
        "pendiente_pago",
        "confirmada",
        "completada",
        "cancelada_cliente",
        "cancelada_negocio",
        "no_asistio",
      ],
      estado_suscripcion: [
        "trial",
        "activa",
        "vencida",
        "suspendida",
        "cancelada",
      ],
      origen_cita: ["portal_publico", "panel"],
      rol_miembro: ["owner", "admin", "profesional"],
    },
  },
} as const

