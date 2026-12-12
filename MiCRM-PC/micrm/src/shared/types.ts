export const CLIENT_STATUSES = ['nuevo','potencial','activo','recurrente','inactivo','preferencial','pendiente_seguimiento'] as const;
export type ClientStatus = typeof CLIENT_STATUSES[number];
export interface Client {
  id: number; name: string; company: string | null; email: string | null; phone: string | null;
  status: ClientStatus; tags: string[]; notes: string | null; next_followup: string | null;
  created_at: string; updated_at: string;
}
export interface StorageInfo { root: string; totalBytes: number; modules: Record<string, number>; }
