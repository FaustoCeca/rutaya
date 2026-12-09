import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { fetchTrip } from "@/lib/osrm";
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
