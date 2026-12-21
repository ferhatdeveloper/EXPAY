import { useEffect, useState } from 'react';
import { useAuthStore } from '@/stores/auth-store';
import { useBranchId } from '@/hooks/use-branch-id';

export function useReportBranch(allowAll = false) {
  const user = useAuthStore((s) => s.user);
  const activeBranchId = useBranchId() ?? '';
  const canQueryAll =
    allowAll && (user?.roleCode === 'ADMIN' || (user?.branchIds?.length ?? 0) === 0 || (user?.branchIds?.length ?? 0) > 1);
  const [branchId, setBranchId] = useState(() => (canQueryAll ? '' : activeBranchId));

  useEffect(() => {
    if (!canQueryAll) setBranchId(activeBranchId);
  }, [activeBranchId, canQueryAll]);

  return { branchId, setBranchId, canQueryAll, activeBranchId };
}
