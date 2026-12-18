import type { QueryClient } from "@tanstack/react-query";
import { Outlet, createRootRouteWithContext } from "@tanstack/react-router";
import { Devtools } from "@/components/layout/Devtools";
import { Toaster } from "@/components/ui/Toaster";

export interface RouterAppContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterAppContext>()({
  component: RootDocument,
});

function RootDocument() {
  return (
    <>
      <Outlet />
      <Toaster richColors />
      <Devtools />
    </>
  );
}
