import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "./api";
import { useToast } from "../components/ui";
import { ymd } from "./format";

export const useApi = <T = any>(url: string | null, opts: { refetchInterval?: number } = {}) =>
  useQuery<T>({ queryKey: [url], queryFn: () => api<T>(url!), enabled: !!url, ...opts });

/** Mutation avec notification et rafraîchissement des données */
export function useAction<A = any, R = any>(fn: (a: A) => Promise<R>, opts: { succes?: string | ((r: R) => string); onSuccess?: (r: R) => void } = {}) {
  const qc = useQueryClient();
  const { notifier } = useToast();
  return useMutation({
    mutationFn: fn,
    onSuccess: (r) => {
      qc.invalidateQueries();
      if (opts.succes) notifier(typeof opts.succes === "function" ? opts.succes(r) : opts.succes);
      opts.onSuccess?.(r);
    },
    onError: (e) => notifier((e as Error).message, "erreur"),
  });
}

export function usePeriode(jours = 30) {
  const n = new Date();
  const [p, setP] = useState({ debut: ymd(new Date(n.getTime() - (jours - 1) * 86400000)), fin: ymd(n) });
  return { ...p, qs: `debut=${p.debut}&fin=${p.fin}`, set: (debut: string, fin: string) => setP({ debut, fin }) };
}

export function useForm<T extends Record<string, any>>(init: T) {
  const [v, setV] = useState<T>(init);
  const champ = (k: keyof T) => ({
    value: (v[k] ?? "") as any,
    onChange: (e: { target: { value: string; type?: string; checked?: boolean } }) =>
      setV((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value })),
  });
  return { v, setV, champ, set: (k: keyof T, val: any) => setV((x) => ({ ...x, [k]: val })) };
}
