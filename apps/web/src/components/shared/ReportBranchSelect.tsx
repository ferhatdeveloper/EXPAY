import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { Label } from '@/components/ui/label';

export function ReportBranchSelect({
  value,
  onChange,
  allowAll = false,
}: {
  value: string;
  onChange: (branchId: string) => void;
  allowAll?: boolean;
}) {
  const { t } = useTranslation();
  const branchIds = useAuthStore((s) => s.user?.branchIds ?? []);
  const { data: branches = [] } = useQuery({
    queryKey: ['branches-list'],
    queryFn: async () => (await api.get('/branches')).data as Array<{ id: string; code: string; name: string }>,
  });
  const visible = branches.filter((branch) => branchIds.length === 0 || branchIds.includes(branch.id));

  if (visible.length === 0) return null;

  return (
    <div className="space-y-2">
      <Label>{t('common.branch')}</Label>
      <select
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className="h-10 w-full rounded-lg border border-gray-200 bg-white px-3 text-base dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 lg:text-sm"
        aria-label={t('nav.activeBranch')}
      >
        {allowAll ? <option value="">{t('common.allBranches')}</option> : null}
        {visible.map((branch) => (
          <option key={branch.id} value={branch.id}>
            {branch.code} · {branch.name}
          </option>
        ))}
      </select>
    </div>
  );
}
