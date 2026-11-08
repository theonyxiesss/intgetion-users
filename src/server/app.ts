import { z, ZodError } from "zod";
import {
  HttpError,
  httpErrorResponse,
  notFound,
  reportError,
  validationError,
} from "@intgetion/kit";
import * as users from "../modules/users/service";
import { isUuid, requireCaller, requireServiceToken } from "./auth";

export type AppConfig = { serviceToken: string };

const factsBody = z
  .object({
    mode: z.enum(["replace", "fill"]),
    facts: z
      .object({
        displayName: z.string().max(200).nullable().optional(),
        country: z.string().max(8).nullable().optional(),
        city: z.string().max(200).nullable().optional(),
        timezone: z.string().max(64).nullable().optional(),
        languages: z
          .array(
            z.object({
              code: z.string().max(8),
              level: z.string().max(16).nullable().optional(),
            }),
          )
          .max(40)
          .optional(),
      })
      .strict(),
  })
  .strict();

const MAX_BODY = 16 * 1024;

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY) {
    throw new HttpError(413, "PAYLOAD_TOO_LARGE", "Body too large");
  }
  try {
    return text ? JSON.parse(text) : {};
  } catch {
    throw validationError({ body: "invalid json" });
  }
}

function uuidParam(value: string | undefined): string {
  if (!value || !isUuid(value)) throw notFound();
  return value;
}

type Result = unknown | Response;

type Route = {
  method: string;
  pattern: RegExp;
  run: (request: Request, params: string[]) => Promise<Result>;
};

const routes: Route[] = [
  {
    method: "GET",
    pattern: /^\/v1\/me\/profile$/,
    run: async (request) => ({
      profile: await users.readSharedProfile(requireCaller(request).userId),
    }),
  },
  {
    method: "PATCH",
    pattern: /^\/v1\/me\/profile$/,
    run: async (request) => {
      const { userId } = requireCaller(request);
      const input = users.sharedProfileInput.parse(await readJson(request));
      return { profile: await users.updateSharedProfile(userId, input) };
    },
  },
  {
    method: "GET",
    pattern: /^\/v1\/me\/wallet$/,
    run: async (request) => {
      const { userId } = requireCaller(request);
      const [wallet, impact] = await Promise.all([
        users.readAccountWallet(userId),
        users.walletChangeImpact(userId),
      ]);
      return { wallet, impact };
    },
  },
  {
    method: "DELETE",
    pattern: /^\/v1\/me\/wallet$/,
    run: async (request) => {
      await users.disconnectAccountWallet(requireCaller(request).userId);
      return new Response(null, { status: 204 });
    },
  },
  {
    method: "POST",
    pattern: /^\/v1\/me\/wallet\/nonce$/,
    run: async (request) => {
      const { userId } = requireCaller(request);
      return users.issueAccountWalletNonce(userId, await readJson(request));
    },
  },
  {
    method: "POST",
    pattern: /^\/v1\/me\/wallet\/verify$/,
    run: async (request) => {
      const { userId } = requireCaller(request);
      return users.verifyAccountWalletSignature(userId, await readJson(request));
    },
  },
  {
    method: "GET",
    pattern: /^\/v1\/users\/([^/]+)\/profile$/,
    run: async (_request, [id]) => ({
      profile: await users.readSharedProfile(uuidParam(id)),
    }),
  },
  {
    method: "POST",
    pattern: /^\/v1\/users\/([^/]+)\/profile\/facts$/,
    run: async (request, [id]) => {
      const input = factsBody.parse(await readJson(request));
      await users.writeSharedFacts(uuidParam(id), input.facts, input.mode);
      return { ok: true };
    },
  },
  {
    method: "GET",
    pattern: /^\/v1\/users\/([^/]+)\/wallet$/,
    run: async (_request, [id]) => ({
      wallet: await users.readAccountWallet(uuidParam(id)),
    }),
  },
  {
    method: "GET",
    pattern: /^\/v1\/users\/([^/]+)\/export$/,
    run: async (_request, [id]) => ({
      profile: await users.exportSharedProfile(uuidParam(id)),
      wallet: await users.readAccountWallet(uuidParam(id)),
    }),
  },
];

export function toResponse(error: unknown): Response {
  if (error instanceof HttpError) return httpErrorResponse(error);
  if (error instanceof ZodError) {
    return httpErrorResponse(validationError(error.issues));
  }
  reportError(error, "users-service");
  return Response.json(
    { error: { code: "INTERNAL", message: "Internal error" } },
    { status: 500 },
  );
}

export function createApp(config: AppConfig) {
  return async function handle(request: Request): Promise<Response> {
    const url = new URL(request.url);
    try {
      if (request.method === "GET" && url.pathname === "/health") {
        return Response.json({ ok: true });
      }
      requireServiceToken(request, config.serviceToken);
      for (const route of routes) {
        if (route.method !== request.method) continue;
        const match = route.pattern.exec(url.pathname);
        if (!match) continue;
        const result = await route.run(request, match.slice(1));
        if (result instanceof Response) return result;
        return Response.json(result, {
          headers: { "cache-control": "no-store" },
        });
      }
      throw notFound();
    } catch (error) {
      return toResponse(error);
    }
  };
}
