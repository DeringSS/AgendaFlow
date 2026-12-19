import { Construction } from 'lucide-react';
import { EmptyState } from '@/shared/components/ui/EmptyState';

interface PlaceholderPageProps {
  title: string;
  description: string;
}

export function PlaceholderPage({ title, description }: PlaceholderPageProps) {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <EmptyState
        icon={<Construction className="h-9 w-9 text-slate-400" />}
        title="Próxima iteración"
        description={description}
      />
    </div>
  );
}
