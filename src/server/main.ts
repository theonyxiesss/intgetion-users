import { createServer, type IncomingMessage } from "node:http";
import { Readable } from "node:stream";
import { logger } from "@intgetion/kit";
import { setUsersPorts } from "../ports";
import { createApp } from "./app";
import { httpUsersPorts } from "./remote-ports";

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is not set`);
  return value;
}

function toRequest(req: IncomingMessage, origin: string): Request {
  const headers = new Headers();
  for (const [key, value] of Object.entries(req.headers)) {
    if (typeof value === "string") headers.set(key, value);
    else if (Array.isArray(value)) headers.set(key, value.join(", "));
  }
  const hasBody = req.method !== "GET" && req.method !== "HEAD";
  return new Request(new URL(req.url ?? "/", origin), {
    method: req.method,
    headers,
    body: hasBody ? (Readable.toWeb(req) as ReadableStream) : undefined,
    duplex: "half",
  } as RequestInit);
}

required("DATABASE_URL");
setUsersPorts(
  httpUsersPorts({
    platformUrl: required("PLATFORM_URL"),
    platformToken: required("PLATFORM_CALLBACK_TOKEN"),
    billingUrl: required("BILLING_URL"),
    billingToken: required("BILLING_SERVICE_TOKEN"),
  }),
);
const handle = createApp({ serviceToken: required("USERS_SERVICE_TOKEN") });
const port = Number(process.env.PORT ?? 4020);

createServer(async (req, res) => {
  const response = await handle(toRequest(req, `http://localhost:${port}`));
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
}).listen(port, () => {
  logger.info({ port }, "users service listening");
});
