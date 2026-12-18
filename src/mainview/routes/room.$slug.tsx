import { createFileRoute, lazyRouteComponent } from "@tanstack/react-router";

export const Route = createFileRoute("/room/$slug")({
  component: lazyRouteComponent(() => import("@/screens/RoomScreen")),
});
