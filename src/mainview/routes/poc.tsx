import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

export const Route = createFileRoute("/poc")({
  component: lazyRouteComponent(() => import("@/screens/PocCallScreen")),
});
