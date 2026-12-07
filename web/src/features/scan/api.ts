import { useQuery } from '@tanstack/react-query';
import { useApi } from '../../lib/api';
import { queryKeys } from '../../lib/query-keys';
import { staleAfter, useInvalidate } from '../../lib/stale';
import { diagnoseResponseSchema, identifySchema, recentDiagnosesSchema } from './schemas';

export { diagnoseResponseSchema, diagnosisSchema, identifySchema } from './schemas';
export type { DiagnoseResponse, Identification } from './schemas';

export interface ScanPayload {
  image_base64: string;
  plant_id?: string;
  note?: string;
}

/**
 * The two vision calls as plain functions; the result screens own when they run.
 * A diagnosis can add tasks and journal entries, so it refreshes those views.
 */
export function useVisionApi() {
  const api = useApi();
  const invalidate = useInvalidate();
  return {
    identify: (req: ScanPayload) => api.send('POST', '/vision/identify', { image_base64: req.image_base64 }, identifySchema),
    /** `retryKey` belongs to the scan, so a retry of it (even after a remount) is saved once. */
    diagnose: async (req: ScanPayload, retryKey: string) => {
      const res = await api.send('POST', '/vision/diagnose', req, diagnoseResponseSchema, {
        idempotencyKey: retryKey,
      });
      if (req.plant_id) invalidate(staleAfter.diagnosis(req.plant_id));
      return res;
    },
  };
}

/** The latest few diagnoses across the garden. A server without the list just shows none. */
export function useRecentDiagnoses() {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.diagnoses.recent,
    queryFn: () => api.get('/diagnosis/outcomes?limit=5', recentDiagnosesSchema),
    retry: false,
  });
}
