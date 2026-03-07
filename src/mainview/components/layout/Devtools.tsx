import { Suspense, lazy } from "react";

const LazyDevtools = import.meta.env.DEV
  ? lazy(async () => {
      const [
        { TanStackDevtools },
        { ReactQueryDevtoolsPanel },
        { TanStackRouterDevtoolsPanel },
        { formDevtoolsPlugin },
      ] = await Promise.all([
        import("@tanstack/react-devtools"),
        import("@tanstack/react-query-devtools"),
        import("@tanstack/react-router-devtools"),
        import("@tanstack/react-form-devtools"),
      ]);

      return {
        default: function DevtoolsPanel() {
          return (
            <TanStackDevtools
              config={{
                position: "bottom-right",
                hideUntilHover: true,
              }}
              plugins={[
                {
                  name: "TanStack Query",
                  render: <ReactQueryDevtoolsPanel />,
                },
                {
                  name: "TanStack Router",
                  render: <TanStackRouterDevtoolsPanel />,
                },
                formDevtoolsPlugin(),
              ]}
            />
          );
        },
      };
    })
  : null;

export function Devtools() {
  if (!LazyDevtools) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <LazyDevtools />
    </Suspense>
  );
}
