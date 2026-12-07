import { supabase } from "@/integrations/supabase/client";

export type AffiliateOrderIdentity = {
  order_id: string;
  affiliate_ref: string;
  name: string;
  email: string;
};

const BATCH_SIZE = 100;

/** The Edge Function returns identities only to the owner of meell-criativa. */
export async function getAffiliateOrderIdentities(
  orderIds: string[],
): Promise<AffiliateOrderIdentity[]> {
  const unique = [...new Set(orderIds.filter(Boolean))];
  const result: AffiliateOrderIdentity[] = [];
  for (let offset = 0; offset < unique.length; offset += BATCH_SIZE) {
    const { data, error } = await supabase.functions.invoke("affiliate-identity", {
      body: { order_ids: unique.slice(offset, offset + BATCH_SIZE) },
    });
    if (error) throw error;
    const identities = (data as { identities?: AffiliateOrderIdentity[] } | null)?.identities;
    if (Array.isArray(identities)) result.push(...identities);
  }
  return result;
}
