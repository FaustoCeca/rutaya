import { createRouter } from "@tanstack/react-router";
import { AppError } from "./components/planner/AppError";
import { rootRoute } from "./routes/__root";
import { indexRoute } from "./routes/index";

const routeTree = rootRoute.addChildren([indexRoute]);

// defaultErrorComponent cubre todas las rutas: un error al renderizar muestra
// AppError en lugar del aviso por defecto del router (en inglés, con el error crudo)
export const router = createRouter({ routeTree, defaultErrorComponent: AppError });

declare module "@tanstack/react-router" {
	interface Register {
		router: typeof router;
	}
}
