import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { toast } from 'sonner';
import { CalendarCheck2, Sparkles } from 'lucide-react';
import { supabase } from '@/shared/lib/supabase';
import { getErrorMessage } from '@/shared/lib/errors';
import { Button } from '@/shared/components/ui/Button';
import { Input } from '@/shared/components/ui/Input';
import { Card } from '@/shared/components/ui/Card';

const loginSchema = z.object({
  email: z.string().email('Ingresá un correo válido.'),
  password: z.string().min(6, 'Mínimo 6 caracteres.'),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const navigate = useNavigate();
  const [demoLoading, setDemoLoading] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  const onSubmit = async (values: LoginForm) => {
    const { error } = await supabase.auth.signInWithPassword(values);
    if (error) {
      toast.error(getErrorMessage(error));
      return;
    }
    toast.success('¡Bienvenido de vuelta!');
    navigate('/panel');
  };

  const handleDemoLogin = async () => {
    setDemoLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: 'demo@agendaflow.app',
      password: 'Demo1234!',
    });
    setDemoLoading(false);

    if (error) {
      toast.error(getErrorMessage(error));
      return;
    }
    toast.success('Entraste a la cuenta Barbero Demo');
    navigate('/panel');
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-12">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-900 text-white">
          <CalendarCheck2 className="h-6 w-6" />
        </div>
        <h1 className="text-2xl font-bold text-slate-900">Iniciar sesión</h1>
        <p className="mt-1 text-sm text-slate-600">Accedé al panel de tu negocio</p>
      </div>

      <Card className="space-y-5">
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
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
            autoComplete="current-password"
            placeholder="••••••••"
            error={errors.password?.message}
            {...register('password')}
          />
          <Button type="submit" className="w-full" loading={isSubmitting}>
            Entrar
          </Button>
        </form>

        <div className="relative">
          <div className="absolute inset-0 flex items-center">
            <div className="w-full border-t border-slate-200" />
          </div>
          <div className="relative flex justify-center text-xs uppercase">
            <span className="bg-white px-2 text-slate-500">o probá al instante</span>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          className="w-full"
          loading={demoLoading}
          onClick={handleDemoLogin}
        >
          <Sparkles className="h-4 w-4 text-sky-600" />
          Entrar como Barbero Demo (1 clic)
        </Button>

        <p className="text-center text-sm text-slate-600">
          ¿Todavía no tenés cuenta?{' '}
          <Link to="/registro" className="font-semibold text-slate-900 underline-offset-4 hover:underline">
            Creá tu negocio gratis
          </Link>
        </p>
      </Card>
    </div>
  );
}
