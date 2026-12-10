import { compressToEncodedURIComponent, decompressFromEncodedURIComponent } from "lz-string";
import type { RouteState, Stop } from "@/hooks/useStops";

export const MAX_SHARED_STOPS = 30;
const MAX_LABEL_LENGTH = 200;

// Forma canónica de un viaje, usada tanto en el link (?r=) como en localStorage
export interface RoutePayload {
	v: 1;
	rt: boolean;
	s: [number, number, string][];
	// true = la última entrada de s es el punto de fin. Sin fin la clave no
	// existe, así los links, el viaje activo y el historial de antes no cambian
	e?: true;
}

function round5(n: number): number {
	return Math.round(n * 1e5) / 1e5;
}

// el fin cuenta solo si es la última parada, hay al menos otra antes y el viaje
// no es de ida y vuelta (son excluyentes, igual que al decodificar)
function hasEnd(state: RouteState): boolean {
	const last = state.stops[state.stops.length - 1];
	return (
		state.endId !== null && !state.roundtrip && state.stops.length >= 2 && last.id === state.endId
	);
}

export function toRoutePayload(state: RouteState): RoutePayload {
	const payload: RoutePayload = {
		v: 1,
		rt: state.roundtrip,
		s: state.stops.map((s) => [round5(s.lat), round5(s.lng), s.label]),
	};
	return hasEnd(state) ? { ...payload, e: true } : payload;
}

export function fromRoutePayload(data: unknown): RouteState | undefined {
	if (typeof data !== "object" || data === null) return undefined;
	const { v, rt, s, e } = data as { v?: unknown; rt?: unknown; s?: unknown; e?: unknown };
	if (v !== 1 || !Array.isArray(s) || s.length > MAX_SHARED_STOPS) return undefined;
	const stops: Stop[] = [];
	for (const entry of s) {
		if (!Array.isArray(entry)) return undefined;
		const [lat, lng, label] = entry;
		if (typeof lat !== "number" || !Number.isFinite(lat) || lat < -90 || lat > 90) return undefined;
		if (typeof lng !== "number" || !Number.isFinite(lng) || lng < -180 || lng > 180)
			return undefined;
		if (typeof label !== "string" || label.length > MAX_LABEL_LENGTH) return undefined;
		stops.push({ id: crypto.randomUUID(), label, lat, lng });
	}
	const roundtrip = rt === true;
	// solo e: true marca el fin; otro valor, menos de 2 paradas o un viaje de
	// ida y vuelta (son excluyentes) se leen como viaje sin fin
	const end = e === true && stops.length >= 2 && !roundtrip ? stops[stops.length - 1] : undefined;
	// un viaje codificado ya fue creado con su punto de partida al frente
	return { stops, roundtrip, originId: stops[0]?.id ?? null, endId: end?.id ?? null };
}

export function sameRoute(a: RouteState, b: RouteState): boolean {
	return JSON.stringify(toRoutePayload(a)) === JSON.stringify(toRoutePayload(b));
}

export function encodeRouteState(state: RouteState): string {
	return compressToEncodedURIComponent(JSON.stringify(toRoutePayload(state)));
}

export function buildShareUrl(state: RouteState): string {
	return `${location.origin}${location.pathname}?r=${encodeRouteState(state)}`;
}

// Comparte la ruta con el share sheet nativo, o copia el enlace como fallback.
// Devuelve el mensaje para el toast, o null si no hay nada que mostrar.
export async function shareRoute(state: RouteState): Promise<string | null> {
	const url = buildShareUrl(state);
	if (navigator.share) {
		try {
			await navigator.share({ title: "RutaYa — Ruta de entregas", url });
		} catch {
			// el usuario cerró el share sheet
		}
		return null;
	}
	try {
		await navigator.clipboard.writeText(url);
		return "Enlace copiado";
	} catch {
		return "No se pudo copiar el enlace";
	}
}

export function decodeRouteState(encoded: string): RouteState | undefined {
	try {
		const json = decompressFromEncodedURIComponent(encoded);
		if (!json) return undefined;
		return fromRoutePayload(JSON.parse(json));
	} catch {
		return undefined;
	}
}
