import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchTrip, type TripResult } from "@/lib/osrm";
import type { Stop } from "./useStops";

// fixedEnd: la última parada de stops es el punto de fin (se visita última)
export function useTrip(stops: Stop[], roundtrip: boolean, fixedEnd = false) {
	const coordsKey = stops.map((s) => `${s.lat.toFixed(5)},${s.lng.toFixed(5)}`).join(";");
	return useQuery({
		queryKey: ["trip", coordsKey, roundtrip, fixedEnd],
		queryFn: () => fetchTrip(stops, roundtrip, fixedEnd),
		enabled: stops.length >= 2,
		staleTime: Number.POSITIVE_INFINITY,
		placeholderData: keepPreviousData,
	});
}

// Orden de visita del viaje calculado, solo si corresponde al set actual de
// paradas (evita numeración inconsistente mientras se recalcula tras agregar o
// quitar una parada). Con fin, un orden que no lo visita último quedó viejo:
// sin él la lista cae al orden de carga, donde el fin ya está último.
export function currentVisitOrder(
	trip: TripResult | undefined,
	stopCount: number,
	hasEnd: boolean,
): number[] | undefined {
	if (!trip || trip.order.length !== stopCount) return undefined;
	if (hasEnd && trip.order[stopCount - 1] !== stopCount - 1) return undefined;
	return trip.order;
}
