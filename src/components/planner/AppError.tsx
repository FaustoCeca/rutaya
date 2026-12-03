// Pantalla de respaldo cuando una ruta falla al renderizar: en vez del aviso por
// defecto del router, el usuario ve qué hacer. Es el defaultErrorComponent del router.
export function AppError() {
	return (
		<main className="flex h-dvh w-full items-center justify-center bg-gray-100 p-6 text-gray-900">
			<section className="w-full max-w-sm rounded-2xl bg-white p-5 text-center shadow-xl">
				<h1 className="font-bold text-gray-900 text-lg">Algo salió mal</h1>
				<p className="mt-1 text-gray-600 text-sm">Recargá la página para seguir.</p>
				<button
					type="button"
					onClick={() => window.location.reload()}
					className="mt-5 w-full rounded-full bg-emerald-600 py-2.5 font-semibold text-sm text-white"
				>
					Recargar
				</button>
			</section>
		</main>
	);
}
