/** Facebook Login deauthorization: a 2xx alone doesn't confirm revocation. */
export async function revokeMetaToken(
  graphUrl: string,
  accessToken: string,
  send: typeof fetch = fetch,
): Promise<boolean> {
  try {
    const res = await send(`${graphUrl}/me/permissions`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${accessToken}` },
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return false;
    const result = await res.json();
    return result === true || (result?.success === true && !result.error);
  } catch {
    return false;
  }
}
