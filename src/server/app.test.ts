import { beforeEach, describe, expect, it, vi } from "vitest";

const service = vi.hoisted(() => ({
  readSharedProfile: vi.fn(async () => null),
  updateSharedProfile: vi.fn(async (_id: string, input: unknown) => input),
  readAccountWallet: vi.fn(async () => null),
  walletChangeImpact: vi.fn(async () => ({
    openPayments: 0,
    unpaidOrders: 0,
    owedRewards: 0,
    blocked: false,
  })),
  disconnectAccountWallet: vi.fn(async () => {}),
  issueAccountWalletNonce: vi.fn(async () => ({ message: "sign me" })),
  verifyAccountWalletSignature: vi.fn(async () => ({ address: "0x1" })),
  writeSharedFacts: vi.fn(async () => {}),
  exportSharedProfile: vi.fn(async () => null),
}));

vi.mock("../modules/users/service", async (orig) => ({
  ...(await orig<typeof import("../modules/users/service")>()),
  ...service,
}));

const { createApp } = await import("./app");

const TOKEN = "test-users-token";
const USER = "22222222-2222-4222-8222-222222222222";
const handle = createApp({ serviceToken: TOKEN });

function call(path: string, init: RequestInit & { user?: string } = {}) {
  const headers = new Headers(init.headers);
  headers.set("authorization", `Bearer ${TOKEN}`);
  if (init.user) headers.set("x-user-id", init.user);
  return handle(new Request(`http://users${path}`, { ...init, headers }));
}

beforeEach(() => vi.clearAllMocks());

describe("users service HTTP", () => {
  it("answers health without a token and refuses a wrong one", async () => {
    expect((await handle(new Request("http://users/health"))).status).toBe(200);
    const refused = await handle(
      new Request("http://users/v1/me/profile", {
        headers: { authorization: "Bearer nope", "x-user-id": USER },
      }),
    );
    expect(refused.status).toBe(401);
  });

  it("needs the person on account routes", async () => {
    expect((await call("/v1/me/profile")).status).toBe(401);
    expect((await call("/v1/me/profile", { user: USER })).status).toBe(200);
    expect(service.readSharedProfile).toHaveBeenCalledWith(USER);
  });

  it("validates the account form before saving", async () => {
    const bad = await call("/v1/me/profile", {
      method: "PATCH",
      user: USER,
      body: JSON.stringify({ email: "a@b.c" }),
    });
    expect(bad.status).toBe(400);
    expect(service.updateSharedProfile).not.toHaveBeenCalled();

    const ok = await call("/v1/me/profile", {
      method: "PATCH",
      user: USER,
      body: JSON.stringify({
        displayName: " Anna ",
        country: "pl",
        city: "",
        timezone: "Europe/Warsaw",
        languages: [],
        about: "",
      }),
    });
    expect(ok.status).toBe(200);
    expect(service.updateSharedProfile).toHaveBeenCalledWith(USER, {
      displayName: "Anna",
      country: "PL",
      city: null,
      timezone: "Europe/Warsaw",
      languages: [],
      about: null,
    });
  });

  it("disconnects the wallet with 204", async () => {
    const response = await call("/v1/me/wallet", { method: "DELETE", user: USER });
    expect(response.status).toBe(204);
    expect(service.disconnectAccountWallet).toHaveBeenCalledWith(USER);
  });

  it("notes facts from another module", async () => {
    const response = await call(`/v1/users/${USER}/profile/facts`, {
      method: "POST",
      body: JSON.stringify({ mode: "fill", facts: { city: "Kraków" } }),
    });
    expect(response.status).toBe(200);
    expect(service.writeSharedFacts).toHaveBeenCalledWith(
      USER,
      { city: "Kraków" },
      "fill",
    );
  });

  it("returns 404 for a bad id or unknown route", async () => {
    expect((await call("/v1/users/not-a-uuid/profile")).status).toBe(404);
    expect((await call("/v1/nothing")).status).toBe(404);
  });
});
