import { useAuthStore } from '@/stores/auth-store';
import { useBranchStore } from '@/stores/branch-store';

/** Oturumdaki kullanıcının seçili şubesi. Seçim yoksa varsayılan şube. */
export function useBranchId(): string | undefined {
  const user = useAuthStore((s) => s.user);
  const selected = useBranchStore((s) => s.branchId);
  const allowed = user?.branchIds ?? [];
  if (selected && (allowed.length === 0 || allowed.includes(selected))) return selected;
  return user?.defaultBranchId ?? allowed[0];
}
