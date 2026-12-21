import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  ShieldCheck,
  Banknote,
  Coins,
  TrendingUp,
  Users,
  Globe,
  BarChart3,
  ArrowLeftRight,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { LocaleCurrencyPicker } from '@/components/shared/LocaleCurrencyPicker';
import { PageInfoButton } from '@/components/shared/PageInfoButton';
import { api } from '@/lib/api';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchStore } from '@/stores/branch-store';
import { useSettingsStore } from '@/stores/settings-store';
import { toast } from 'sonner';
import '@/components/layout/mobile-web.css';

const schema = z.object({
  username: z.string().min(3, 'auth.usernameMin'),
  password: z.string().min(6, 'auth.passwordMin'),
  tenantCode: z.string().min(1, 'auth.tenantRequired'),
  remember: z.boolean().optional(),
});

type LoginFormData = z.infer<typeof schema>;
type DemoAccount = {
  username: string;
  password: string;
  labelKey: string;
  country: 'TR' | 'IQ';
  icon: typeof ShieldCheck;
};

const DEMO_ACCOUNTS: DemoAccount[] = [
  { username: 'admin', password: 'admin123', labelKey: 'auth.demoAdminTr', country: 'TR', icon: ShieldCheck },
  { username: 'admin_iq', password: 'admin123', labelKey: 'auth.demoAdminIq', country: 'IQ', icon: Globe },
  { username: 'vezne_tr', password: 'vezne123', labelKey: 'auth.demoVezneTr', country: 'TR', icon: Users },
];

const inputClassName =
  'h-10 w-full rounded-xl border border-gray-200 bg-gray-50 px-3 text-base focus:outline-none focus:ring-2 focus:ring-blue-500 hover:bg-white dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50 dark:hover:bg-slate-700 sm:text-sm';

const errorInputClassName = 'border-red-500 bg-red-50 text-red-700 dark:border-red-500 dark:bg-red-950/40 dark:text-red-200';

export function LoginPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useAuthStore((s) => s.user);
  const setSession = useAuthStore((s) => s.setSession);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);
  const [remember, setRemember] = useState(false);
  const { register, handleSubmit, setValue, formState: { errors } } = useForm<LoginFormData>({
    resolver: zodResolver(schema),
    defaultValues: { tenantCode: 'expay' },
  });

  useEffect(() => {
    if (user) navigate('/', { replace: true });
  }, [user, navigate]);

  const doLogin = async (username: string, password: string, tenantCode: string) => {
    try {
      const res = await api.post('/auth/login', { username, password, tenantCode });
      setSession(res.data.user, res.data.accessToken, res.data.refreshToken);
      useBranchStore.getState().setBranchId(res.data.user?.defaultBranchId ?? null);
      void useSettingsStore.getState().hydrate();
      navigate('/');
      return true;
    } catch {
      toast.error(t('auth.invalidCredentials'));
      return false;
    }
  };

  const onSubmit = async (data: LoginFormData) => {
    setLoading(true);
    try {
      await doLogin(data.username, data.password, data.tenantCode);
    } finally {
      setLoading(false);
    }
  };

  const onDemoLogin = async (account: DemoAccount) => {
    setDemoLoading(account.username);
    setValue('username', account.username);
    setValue('password', account.password);
    setValue('tenantCode', 'expay');
    await doLogin(account.username, account.password, 'expay');
    setDemoLoading(null);
  };

  return (
    <div className="login-page flex min-h-[100dvh] w-full flex-col bg-gray-50 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] dark:bg-slate-950 md:flex-row md:pt-0 md:pb-0">
      <main className="order-1 flex w-full flex-1 flex-col bg-white dark:bg-slate-900 md:order-2 md:w-1/2 md:items-center md:justify-center md:px-12 lg:px-20">
        <div className="flex items-center justify-between gap-2 border-b border-gray-200 px-4 py-3 dark:border-slate-800 md:hidden">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F5B041] text-[#0B1120]">
              <ArrowLeftRight className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-extrabold tracking-tight text-gray-900 dark:text-slate-50">EXPAY</p>
              <p className="truncate text-[11px] text-gray-500 dark:text-slate-400">{t('auth.centralManagement')}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <PageInfoButton variant="inline" />
            <LocaleCurrencyPicker compact />
          </div>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col px-4 py-5 sm:px-8 md:flex-none md:py-10">
          <div className="mb-5 hidden items-start justify-between gap-3 md:flex">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-gray-900 dark:text-slate-50">{t('auth.loginTitle')}</h1>
              <p className="mt-2 text-sm text-gray-600 dark:text-slate-400">{t('auth.loginSubtitle')}</p>
            </div>
            <div className="flex items-center gap-2">
              <PageInfoButton variant="header" />
              <LocaleCurrencyPicker />
            </div>
          </div>

          <div className="mb-5 md:hidden">
            <h1 className="text-[1.45rem] font-extrabold tracking-tight text-gray-900 dark:text-slate-50">{t('auth.loginTitle')}</h1>
            <p className="mt-1.5 text-sm leading-6 text-gray-600 dark:text-slate-400">{t('auth.loginSubtitle')}</p>
            <Link
              to="/markets"
              className="mt-3 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-gray-200 bg-gray-50 text-sm font-semibold text-gray-800 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100"
            >
              <TrendingUp className="h-4 w-4" />
              {t('auth.viewMarkets')}
            </Link>
          </div>

          <Card className="border-0 bg-transparent p-0 shadow-none dark:bg-transparent md:border md:border-gray-200 md:bg-white md:p-8 md:shadow-sm dark:md:border-slate-800 dark:md:bg-slate-900">
            <form className="space-y-4" onSubmit={handleSubmit(onSubmit)}>
              <div className="space-y-2">
                <Label htmlFor="username" className="text-gray-600 dark:text-slate-400">{t('auth.username')}</Label>
                <div className="relative">
                  <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" aria-hidden="true" />
                  <Input
                    id="username"
                    type="text"
                    autoComplete="username"
                    inputMode="text"
                    placeholder={t('auth.usernamePlaceholder')}
                    className={`${inputClassName} pl-10 ${errors.username ? errorInputClassName : ''}`}
                    {...register('username')}
                  />
                </div>
                {errors.username && <p className="text-xs text-red-600 dark:text-red-400">{t(errors.username.message as string)}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="password" className="text-gray-600 dark:text-slate-400">{t('auth.password')}</Label>
                <div className="relative">
                  <LockKeyhole className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" aria-hidden="true" />
                  <Input
                    id="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder={t('auth.passwordPlaceholder')}
                    className={`${inputClassName} px-10 ${errors.password ? errorInputClassName : ''}`}
                    {...register('password')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((visible) => !visible)}
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-lg text-gray-400 hover:text-gray-600 dark:text-slate-500 dark:hover:text-slate-300"
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
                  </button>
                </div>
                {errors.password && <p className="text-xs text-red-600 dark:text-red-400">{t(errors.password.message as string)}</p>}
              </div>

              <div className="space-y-2">
                <Label htmlFor="tenantCode" className="text-gray-600 dark:text-slate-400">{t('auth.tenantCodeLabel')}</Label>
                <div className="relative">
                  <Building2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400 dark:text-slate-500" aria-hidden="true" />
                  <Input
                    id="tenantCode"
                    type="text"
                    autoComplete="organization"
                    placeholder={t('auth.tenantPlaceholder')}
                    className={`${inputClassName} pl-10 ${errors.tenantCode ? errorInputClassName : ''}`}
                    {...register('tenantCode')}
                  />
                </div>
                {errors.tenantCode && <p className="text-xs text-red-600 dark:text-red-400">{t(errors.tenantCode.message as string)}</p>}
              </div>

              <div className="flex items-center justify-between gap-3 pt-1 text-sm">
                <label className="flex min-h-10 cursor-pointer items-center gap-2 text-gray-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={remember}
                    onChange={(event) => setRemember(event.target.checked)}
                    className="h-4 w-4 rounded border-gray-300 text-blue-600 focus:ring-2 focus:ring-blue-500 dark:border-slate-600 dark:bg-slate-800"
                  />
                  {t('auth.remember')}
                </label>
                <button type="button" className="font-medium text-blue-600 dark:text-blue-400">
                  {t('auth.forgotPassword')}
                </button>
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="mobile-cta h-10 w-full rounded-xl bg-blue-600 text-base font-semibold text-white hover:bg-blue-700 md:text-sm"
              >
                {loading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" /> : null}
                {loading ? t('auth.loggingIn') : t('auth.loginButton')}
              </Button>
            </form>

            <div className="relative my-5">
              <div className="absolute inset-0 flex items-center">
                <span className="w-full border-t border-gray-200 dark:border-slate-800" />
              </div>
              <div className="relative flex justify-center text-xs uppercase">
                <span className="bg-white px-3 text-gray-500 dark:bg-slate-900 dark:text-slate-500">{t('auth.demoAccounts')}</span>
              </div>
            </div>

            <div className="grid gap-2">
              {DEMO_ACCOUNTS.map((account) => {
                const AccountIcon = account.icon;
                return (
                  <Button
                    key={account.username}
                    type="button"
                    variant="outline"
                    disabled={loading || demoLoading !== null}
                    onClick={() => onDemoLogin(account)}
                    className={`h-auto min-h-10 w-full justify-between rounded-xl border-gray-200 bg-gray-50 px-3 py-2 text-sm text-gray-900 hover:bg-gray-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-50 dark:hover:bg-slate-700 ${demoLoading === account.username ? 'border-blue-500 bg-blue-50 text-blue-700 dark:border-blue-500 dark:bg-blue-950/40 dark:text-blue-200' : ''}`}
                  >
                    <span className="flex items-center gap-2.5">
                      <AccountIcon className="h-4 w-4 text-blue-600 dark:text-blue-400" aria-hidden="true" />
                      <span>{account.country === 'TR' ? '🇹🇷' : '🇮🇶'} {t(account.labelKey)}</span>
                    </span>
                    {demoLoading === account.username ? (
                      <Loader2 className="h-4 w-4 animate-spin text-blue-600" aria-label={t('auth.loggingIn')} />
                    ) : (
                      <span className="text-xs text-gray-500 dark:text-slate-400">{account.username}</span>
                    )}
                  </Button>
                );
              })}
            </div>
          </Card>

          <Link
            to="/markets"
            className="mt-4 hidden h-10 items-center justify-center gap-2 text-sm font-semibold text-blue-600 md:inline-flex dark:text-blue-400"
          >
            <TrendingUp className="h-4 w-4" />
            {t('auth.viewMarkets')}
          </Link>
          <p className="mt-5 text-center text-xs text-gray-500 dark:text-slate-500">{t('auth.copyright')}</p>
        </div>
      </main>

      <aside className="order-2 hidden w-full flex-col justify-center overflow-hidden bg-gradient-to-br from-blue-600 to-blue-700 px-8 py-12 text-white md:order-1 md:flex md:w-1/2 md:items-center md:px-12 lg:px-20">
        <div className="relative mx-auto w-full max-w-lg">
          <div className="absolute -right-32 -top-32 h-80 w-80 rounded-full border border-white/10" />
          <div className="absolute -bottom-40 -left-32 h-96 w-96 rounded-full border border-white/10" />
          <div className="relative">
            <div className="mb-8 flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl border border-white/20 bg-white/15 shadow-premium backdrop-blur-sm">
                <Banknote className="h-9 w-9" aria-hidden="true" />
              </div>
              <div>
                <p className="text-2xl font-bold tracking-tight">EXPAY Exchange</p>
                <p className="text-sm font-medium text-blue-100">{t('auth.centralDashboard')}</p>
              </div>
            </div>
            <p className="text-sm font-semibold uppercase tracking-[0.2em] text-blue-100">{t('auth.controlCenter')}</p>
            <h2 className="mt-4 max-w-md text-3xl font-bold leading-tight sm:text-4xl">{t('auth.manageAllOps')}</h2>
            <p className="mt-4 max-w-md text-base leading-7 text-blue-100">{t('auth.manageAllOpsDesc')}</p>
            <div className="mt-10 grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <Coins className="mb-3 h-5 w-5 text-blue-100" aria-hidden="true" />
                <p className="font-semibold">{t('auth.multiBranch')}</p>
                <p className="mt-1 text-xs text-blue-100">{t('auth.multiBranchDesc')}</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <TrendingUp className="mb-3 h-5 w-5 text-blue-100" aria-hidden="true" />
                <p className="font-semibold">{t('auth.realtime')}</p>
                <p className="mt-1 text-xs text-blue-100">{t('auth.realtimeDesc')}</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <ShieldCheck className="mb-3 h-5 w-5 text-blue-100" aria-hidden="true" />
                <p className="font-semibold">{t('auth.bddkCompliant')}</p>
                <p className="mt-1 text-xs text-blue-100">{t('auth.bddkCompliantDesc')}</p>
              </div>
              <div className="rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
                <BarChart3 className="mb-3 h-5 w-5 text-blue-100" aria-hidden="true" />
                <p className="font-semibold">{t('auth.roleBased')}</p>
                <p className="mt-1 text-xs text-blue-100">{t('auth.roleBasedDesc')}</p>
              </div>
            </div>
            <div className="mt-10 flex items-center gap-2 text-sm text-blue-100">
              <Check className="h-4 w-4" aria-hidden="true" />
              {t('auth.secureContinuous')}
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
}
