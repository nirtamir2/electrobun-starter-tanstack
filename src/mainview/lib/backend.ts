import { createORPCClient } from "@orpc/client";
import { RPCLink } from "@orpc/client/fetch";
import type { RouterClient } from "@orpc/server";
import { createAuthClient } from "better-auth/react";
import type { DeskraRpcRouter } from "@backend/orpc/router";

function readApiBaseUrl() {
  const params = new URL(globalThis.location.href).searchParams;
  const fromQuery = params.get("api");
  if (fromQuery) {
    return fromQuery.replace(/\/$/, "");
  }

  return "http://127.0.0.1:8788";
}

export const backendBaseUrl = readApiBaseUrl();

export const authClient = createAuthClient({
  basePath: "/api/auth",
  baseURL: backendBaseUrl,
});

type DeskraRpcClient = RouterClient<DeskraRpcRouter>;

export const rpcClient = createORPCClient<DeskraRpcClient>(
  new RPCLink({
    url: `${backendBaseUrl}/rpc`,
    fetch(request, init) {
      return fetch(request, {
        credentials: "include",
        ...init,
      });
    },
  }),
);
