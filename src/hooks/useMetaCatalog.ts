import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  fetchMetaConnection,
  fetchMetaMappings,
  fetchMetaSyncLogs,
  fetchMetaSyncStatus,
  startOAuth,
  completeOAuth,
  syncProductsNow,
  disconnectMeta,
} from "@/lib/meta";

export function useMetaConnection(catalogId: string | undefined) {
  return useQuery({
    queryKey: ["meta-connection", catalogId],
    enabled: !!catalogId,
    queryFn: () => fetchMetaConnection(catalogId!),
    refetchInterval: false,
  });
}

export function useMetaMappings(catalogId: string | undefined) {
  return useQuery({
    queryKey: ["meta-mappings", catalogId],
    enabled: !!catalogId,
    queryFn: () => fetchMetaMappings(catalogId!),
  });
}

export function useMetaSyncLogs(catalogId: string | undefined) {
  return useQuery({
    queryKey: ["meta-sync-logs", catalogId],
    enabled: !!catalogId,
    queryFn: () => fetchMetaSyncLogs(catalogId!),
  });
}

export function useMetaSyncStatus(catalogId: string | undefined) {
  return useQuery({
    queryKey: ["meta-sync-status", catalogId],
    enabled: !!catalogId,
    queryFn: () => fetchMetaSyncStatus(catalogId!),
  });
}

export function useStartOAuth() {
  return useMutation({
    mutationFn: ({ catalogId, phoneNumber }: { catalogId: string; phoneNumber?: string }) =>
      startOAuth(catalogId, phoneNumber),
  });
}

export function useCompleteOAuth() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ code, state }: { code: string; state: string }) => completeOAuth(code, state),
    onSuccess: (data) => {
      // O callback devolve o catalog_id: `state` agora é opaco e de uso único.
      if (data?.catalog_id) {
        qc.invalidateQueries({ queryKey: ["meta-connection", data.catalog_id] });
        qc.invalidateQueries({ queryKey: ["meta-sync-status", data.catalog_id] });
        qc.invalidateQueries({ queryKey: ["my-catalog"] });
      }
    },
  });
}

export function useSyncProducts(catalogId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => syncProductsNow(catalogId!),
    onSuccess: () => {
      if (catalogId) {
        qc.invalidateQueries({ queryKey: ["meta-connection", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-mappings", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-sync-logs", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-sync-status", catalogId] });
      }
    },
  });
}

export function useDisconnectMeta(catalogId: string | undefined) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: () => disconnectMeta(catalogId!),
    onSuccess: () => {
      if (catalogId) {
        qc.invalidateQueries({ queryKey: ["meta-connection", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-mappings", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-sync-logs", catalogId] });
        qc.invalidateQueries({ queryKey: ["meta-sync-status", catalogId] });
        qc.invalidateQueries({ queryKey: ["my-catalog"] });
      }
    },
  });
}
