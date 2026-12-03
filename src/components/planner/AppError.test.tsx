import {
	createMemoryHistory,
	createRootRoute,
	createRoute,
	createRouter,
	Outlet,
	RouterProvider,
} from "@tanstack/react-router";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ReactNode } from "react";
import { router as appRouter } from "@/router";

// Monta una ruta con la misma configuración de errores que el router de la app
function renderRoute(Page: () => ReactNode) {
	const rootRoute = createRootRoute({ component: () => <Outlet /> });
	const pageRoute = createRoute({
		getParentRoute: () => rootRoute,
		path: "/",
		component: Page,
	});
	const router = createRouter({
		routeTree: rootRoute.addChildren([pageRoute]),
		history: createMemoryHistory({ initialEntries: ["/"] }),
		defaultErrorComponent: appRouter.options.defaultErrorComponent,
	});
	render(<RouterProvider router={router} />);
}

function BrokenPage(): ReactNode {
	throw new Error("boom");
}

function WorkingPage() {
	return <p>Paradas del día</p>;
}

afterEach(() => {
	vi.restoreAllMocks();
	vi.unstubAllGlobals();
});

describe("AppError", () => {
	describe("when a route component throws while rendering", () => {
		it("should show the fallback and reload the page from its button", async () => {
			// Given — React y el router loguean el error capturado; los silenciamos
			vi.spyOn(console, "error").mockImplementation(() => {});
			vi.spyOn(console, "warn").mockImplementation(() => {});
			const reload = vi.fn();
			vi.stubGlobal("location", { ...window.location, reload });
			const user = userEvent.setup();
			renderRoute(BrokenPage);

			// When
			const heading = await screen.findByRole("heading", { name: "Algo salió mal" });
			expect(heading).toBeInTheDocument();
			expect(screen.getByText("Recargá la página para seguir.")).toBeInTheDocument();
			await user.click(screen.getByRole("button", { name: "Recargar" }));

			// Then
			expect(reload).toHaveBeenCalledTimes(1);
		});
	});

	describe("when nothing throws", () => {
		it("should render the route without the fallback", async () => {
			// Given / When
			renderRoute(WorkingPage);

			// Then
			expect(await screen.findByText("Paradas del día")).toBeInTheDocument();
			expect(screen.queryByRole("heading", { name: "Algo salió mal" })).not.toBeInTheDocument();
			expect(screen.queryByRole("button", { name: "Recargar" })).not.toBeInTheDocument();
		});
	});
});
