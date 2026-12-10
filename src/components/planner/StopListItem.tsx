import type { Stop } from "@/hooks/useStops";
import { formatDistance, formatDuration } from "@/lib/format";
import type { TripLeg } from "@/lib/osrm";

interface StopListItemProps {
	stop: Stop;
	visitNumber: number;
	isOrigin: boolean;
	// punto de fin: se visita último y no es una entrega
	isEnd: boolean;
	// tramo que llega a esta parada desde la anterior (undefined para el origen)
	leg: TripLeg | undefined;
	// viaje confirmado: la fila se muestra sin acciones
	readonly: boolean;
	// en viaje activo la parada se puede marcar entregada (el origen, el fin y el preview no)
	deliverable: boolean;
	delivered: boolean;
	onToggleDelivered: () => void;
	onRemove: () => void;
	onMakeOrigin: () => void;
	onMakeEnd: () => void;
	onClearEnd: () => void;
}

const PILL_BUTTON =
	"shrink-0 whitespace-nowrap rounded-full border border-gray-200 px-2.5 py-1 text-gray-600 text-xs hover:border-emerald-600 hover:text-emerald-700";

export function StopListItem({
	stop,
	visitNumber,
	isOrigin,
	isEnd,
	leg,
	readonly,
	deliverable,
	delivered,
	onToggleDelivered,
	onRemove,
	onMakeOrigin,
	onMakeEnd,
	onClearEnd,
}: StopListItemProps) {
	const badgeColor = isOrigin ? "bg-emerald-600" : isEnd ? "bg-violet-600" : "bg-blue-600";
	const badge = (
		<span
			className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full font-bold text-sm text-white ${badgeColor}`}
		>
			{visitNumber}
		</span>
	);
	const legText = leg && `+${formatDuration(leg.duration)} · ${formatDistance(leg.distance)}`;
	let subtitle = legText && <p className="text-gray-500 text-xs">{legText}</p>;
	if (isOrigin) {
		subtitle = <p className="font-medium text-emerald-700 text-xs">Origen</p>;
	} else if (isEnd) {
		// como "Origen", con su propio color; el tramo que llega al fin se sigue viendo
		subtitle = (
			<p className="text-xs">
				<span className="font-medium text-violet-700">Fin</span>
				{legText && <span className="text-gray-500"> · {legText}</span>}
			</p>
		);
	}
	const details = (
		<div className="min-w-0 flex-1">
			<p
				className={`truncate text-sm ${delivered ? "text-gray-400 line-through" : "text-gray-900"}`}
			>
				{stop.label}
			</p>
			{subtitle}
		</div>
	);
	if (deliverable) {
		// toda la fila es el target del toque: marca/desmarca la entrega
		return (
			<li className="px-4 py-2.5">
				<label className="flex cursor-pointer items-center gap-3">
					{badge}
					{details}
					<input
						type="checkbox"
						checked={delivered}
						onChange={onToggleDelivered}
						aria-label={`Entregada: ${stop.label}`}
						className="h-6 w-6 shrink-0 appearance-none rounded-full border-2 border-gray-300 text-center font-bold text-sm text-white leading-5 checked:border-emerald-600 checked:bg-emerald-600 checked:before:block checked:before:content-['✓']"
					/>
				</label>
			</li>
		);
	}
	return (
		<li className="flex items-center gap-3 px-4 py-2.5">
			{badge}
			{details}
			{!readonly && !isOrigin && (
				// en pantallas angostas los dos botones se apilan para no comerse la dirección
				<div className="flex shrink-0 flex-col gap-1 sm:flex-row">
					<button
						type="button"
						onClick={onMakeOrigin}
						aria-label={`Empezar la ruta desde ${stop.label}`}
						title="Usar esta parada como punto de partida"
						className={PILL_BUTTON}
					>
						Empezar acá
					</button>
					{isEnd ? (
						<button
							type="button"
							onClick={onClearEnd}
							title="Dejar de terminar el viaje en esta parada"
							className={PILL_BUTTON}
						>
							Quitar fin
						</button>
					) : (
						<button
							type="button"
							onClick={onMakeEnd}
							aria-label={`Terminar la ruta en ${stop.label}`}
							title="Usar esta parada como punto de fin"
							className={PILL_BUTTON}
						>
							Terminar acá
						</button>
					)}
				</div>
			)}
			{!readonly && (
				<button
					type="button"
					onClick={onRemove}
					aria-label={`Eliminar ${stop.label}`}
					title="Eliminar"
					className="shrink-0 rounded-full p-2 text-gray-400 hover:bg-gray-100 hover:text-red-600"
				>
					<svg viewBox="0 0 24 24" fill="currentColor" className="h-4 w-4" aria-hidden="true">
						<path d="M9 3a1 1 0 0 0-1 1v1H4.5a1 1 0 1 0 0 2h15a1 1 0 1 0 0-2H16V4a1 1 0 0 0-1-1H9zM6.5 9l.9 11.1A2 2 0 0 0 9.39 22h5.22a2 2 0 0 0 1.99-1.9L17.5 9h-11z" />
					</svg>
				</button>
			)}
		</li>
	);
}
