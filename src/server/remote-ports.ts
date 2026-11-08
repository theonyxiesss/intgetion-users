import type { UsersPorts } from "../ports";

export type RemoteConfig = {
  platformUrl: string;
  platformToken: string;
  billingUrl: string;
  billingToken: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
};

/** Ports answered over HTTP: platform callbacks and the billing service. */
export function httpUsersPorts(config: RemoteConfig): UsersPorts {
  const doFetch = config.fetchImpl ?? fetch;
  const timeoutMs = config.timeoutMs ?? 5000;

  async function call(
    base: string,
    token: string,
    path: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const response = await doFetch(`${base.replace(/\/+$/, "")}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${token}`,
        "content-type": "application/json",
        ...init.headers,
      },
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) throw new Error(`${path} answered ${response.status}`);
    return response;
  }

  const platform = (path: string, init?: RequestInit) =>
    call(config.platformUrl, config.platformToken, path, init);

  return {
    async walletPaymentsInFlight(userId, address) {
      const query = new URLSearchParams({ userId, address });
      const response = await platform(`/api/internal/users/wallet-usage?${query}`);
      const body = (await response.json()) as {
        openPayments: number;
        unpaidOrders: number;
      };
      return { openPayments: body.openPayments, unpaidOrders: body.unpaidOrders };
    },
    async owedWalletRewards(userId) {
      const query = new URLSearchParams({ userId });
      const response = await platform(`/api/internal/users/owed-rewards?${query}`);
      return ((await response.json()) as { owed: number }).owed;
    },
    async isSanctionedAddress(address) {
      const query = new URLSearchParams({ address });
      const response = await call(
        config.billingUrl,
        config.billingToken,
        `/v1/sanctions/check?${query}`,
      );
      return ((await response.json()) as { sanctioned: boolean }).sanctioned;
    },
    async notifyPlatformOwners(subject, text) {
      await platform("/api/internal/users/notify-owners", {
        method: "POST",
        body: JSON.stringify({ subject, text }),
      });
    },
    async recordAudit(entry) {
      await platform("/api/internal/users/audit", {
        method: "POST",
        body: JSON.stringify(entry),
      });
    },
  };
}
