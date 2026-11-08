import { describe, expect, it, vi } from "vitest";
import { httpUsersPorts } from "./remote-ports";

function setup(answer: (url: string) => Response) {
  const fetchImpl = vi.fn(async (url: string) => answer(url));
  const ports = httpUsersPorts({
    platformUrl: "https://platform.test/",
    platformToken: "p-token",
    billingUrl: "https://billing.test",
    billingToken: "b-token",
    fetchImpl: fetchImpl as unknown as typeof fetch,
  });
  return { ports, fetchImpl };
}

function headerOf(call: unknown[]): string {
  return ((call[1] as RequestInit).headers as Record<string, string>).authorization;
}

describe("users remote ports", () => {
  it("asks billing for sanctions with the billing token", async () => {
    const { ports, fetchImpl } = setup(() => Response.json({ sanctioned: true }));
    await expect(ports.isSanctionedAddress("0xabc")).resolves.toBe(true);
    expect(fetchImpl.mock.calls[0]![0]).toBe(
      "https://billing.test/v1/sanctions/check?address=0xabc",
    );
    expect(headerOf(fetchImpl.mock.calls[0]!)).toBe("Bearer b-token");
  });

  it("asks the platform for wallet usage with the platform token", async () => {
    const { ports, fetchImpl } = setup(() =>
      Response.json({ openPayments: 1, unpaidOrders: 2 }),
    );
    await expect(ports.walletPaymentsInFlight("u1", "0xabc")).resolves.toEqual({
      openPayments: 1,
      unpaidOrders: 2,
    });
    expect(fetchImpl.mock.calls[0]![0]).toBe(
      "https://platform.test/api/internal/users/wallet-usage?userId=u1&address=0xabc",
    );
    expect(headerOf(fetchImpl.mock.calls[0]!)).toBe("Bearer p-token");
  });

  it("fails loudly when a callback refuses", async () => {
    const { ports } = setup(() => new Response(null, { status: 500 }));
    await expect(ports.recordAudit({ actorId: null, action: "a", entityType: "b" }))
      .rejects.toThrow("500");
  });
});
