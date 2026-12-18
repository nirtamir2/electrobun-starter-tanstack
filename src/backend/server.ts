import { Hono } from "hono";
import { cors } from "hono/cors";
import { RPCHandler } from "@orpc/server/fetch";
import { auth } from "./auth";
import { env } from "./env";
import { rpcRouter } from "./orpc/router";

const app = new Hono();
const rpcHandler = new RPCHandler(rpcRouter);

app.use(
  "*",
  cors({
    allowHeaders: ["authorization", "content-type"],
    allowMethods: ["GET", "POST", "OPTIONS"],
    credentials: true,
    origin: env.DESKRA_APP_URL,
  }),
);

app.get("/health", (context) =>
  context.json({
    ok: true,
    service: "deskra-api",
    time: new Date().toISOString(),
  }),
);

app.all("/api/auth/*", async (context) => auth.handler(context.req.raw));

app.all("/rpc/*", async (context) => {
  const session = await auth.api.getSession({
    headers: context.req.raw.headers,
  });

  const result = await rpcHandler.handle(context.req.raw, {
    context: {
      session,
    },
    prefix: "/rpc",
  });

  if (!result.matched) {
    return context.json(
      {
        code: "NOT_FOUND",
        message: "RPC procedure not found",
      },
      404,
    );
  }

  return result.response;
});

const port = Number(process.env.PORT ?? 8788);

console.log(`Deskra API listening on http://localhost:${port}`);

export default {
  fetch: app.fetch,
  port,
};
