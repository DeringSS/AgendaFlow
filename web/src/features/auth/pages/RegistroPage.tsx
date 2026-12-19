import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { CalendarCheck2 } from 'lucide-react';
import { supabase } from '@/shared/lib/supabase';
import { getErrorMessage } from '@/shared/lib/errors';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Card } from '@/shared/components/ui/Card';

const registroSchema = z.object({
  nombreCompleto: z.string().trim().min(2, 'Ingresá tu nombre completo.').max(120),
  email: z.string().email('Ingresá un correo válido.'),
  password: z.string().min(8, 'La contraseña debe tener al menos 8 caracteres.'),
});

type RegistroForm = z.infer<typeof registroSchema>;

export function RegistroPage() {
  const navigate = useNavigate();

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegistroForm>({
    resolver: zodResolver(registroSchema),
  });

  const onSubmit = async (values: RegistroForm) => {
    const { data, error } = await supabase.auth.signUp({
      email: values.email,
      password: values.password,
      options: {
        data: { nombre_completo: values.nombreCompleto },
      },
    });

    if (error) {
      toast.error(getErrorMessage(error));
      return;
    }

    if (data.session) {
      toast.success('¡Cuenta creada! Configuremos tu negocio.');
      navigate('/onboarding');
    } else {
      toast.success('Revisá tu correo para confirmar tu cuenta.');
      navigate('/login');
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <CalendarCheck2 className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Creá tu cuenta</h1>
        <p className="mt-1 text-sm text-slate-600">14 días de prueba gratis, sin tarjeta</p>
      </div>

      <Card className="space-y-5">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input
            label="Tu nombre completo"
            placeholder="Ej. Carlos Méndez"
            error={errors.nombreCompleto?.message}
            {...register('nombreCompleto')}
          />
          <Input
            label="Correo electrónico"
            type="email"
            autoComplete="email"
            placeholder="vos@tunegocio.com"
            error={errors.email?.message}
            {...register('email')}
          />
          <Input
            label="Contraseña"
            type="password"
            autoComplete="new-password"
            placeholder="Mínimo 8 caracteres"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Crear cuenta y continuar
          </Button>
        </form>

        <p className="text-center text-sm text-slate-600">
          ¿Ya tenés cuenta?{' '}
          <Link to="/login" className="font-semibold text-slate-900 underline-offset-4 hover:underline">
            Iniciá sesión
          </Link>
        </p>
      </Card>
    </div>
  );
}
