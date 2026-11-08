import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { generatePrivateKey, privateKeyToAccount } from "viem/accounts";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getDb } from "@intgetion/kit";
import { setUsersPorts } from "../../ports";
import {
  issueAccountWalletNonce,
  readAccountWallet,
  readSharedProfile,
  updateSharedProfile,
  verifyAccountWalletSignature,
  writeSharedFacts,
} from "./service";

const first = randomUUID();
const second = randomUUID();
const audits: string[] = [];

setUsersPorts({
  walletPaymentsInFlight: async () => ({ openPayments: 0, unpaidOrders: 0 }),
  owedWalletRewards: async () => 0,
  isSanctionedAddress: async () => false,
  notifyPlatformOwners: async () => {},
  recordAudit: async (entry) => {
    audits.push(entry.action);
  },
});

beforeAll(async () => {
  await getDb().execute(sql`
    insert into public.users (id, auth_uid, terms_accepted_at, terms_version)
    values (${first}, ${randomUUID()}, now(), 'test'),
           (${second}, ${randomUUID()}, now(), 'test')
  `);
});

afterAll(async () => {
  await getDb().execute(sql`delete from public.users where id in (${first}, ${second})`);
});

async function link(userId: string, key: `0x${string}`) {
  const account = privateKeyToAccount(key);
  const { message } = await issueAccountWalletNonce(userId, {
    address: account.address,
    chainId: 8453,
  });
  const signature = await account.signMessage({ message });
  return verifyAccountWalletSignature(userId, { signature });
}

describe("users in Postgres", () => {
  it("saves the account form and notes facts from a role form", async () => {
    await updateSharedProfile(first, {
      displayName: "Anna",
      country: "PL",
      city: null,
      timezone: "Europe/Warsaw",
      languages: [{ code: "en", level: "C1" }],
      about: null,
    });
    await writeSharedFacts(first, { city: "Kraków", displayName: "Nick" }, "fill");
    const profile = await readSharedProfile(first);
    expect(profile).toMatchObject({
      displayName: "Anna",
      city: "Kraków",
      languages: [{ code: "en", level: "C1" }],
    });
  });

  it("links a proven wallet once per account and refuses it for another", async () => {
    const key = generatePrivateKey();
    const linked = await link(first, key);
    expect(linked.address).toBe(privateKeyToAccount(key).address.toLowerCase());
    expect(await readAccountWallet(first)).toMatchObject({ address: linked.address });
    expect(audits).toContain("account.wallet_link");

    await expect(link(second, key)).rejects.toMatchObject({
      status: 409,
      code: "WALLET_TAKEN",
    });
    expect(await readAccountWallet(second)).toBeNull();
  });
});
