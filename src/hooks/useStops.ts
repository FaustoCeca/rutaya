import { useReducer } from "react";

export interface Stop {
	id: string;
	label: string;
	lat: number;
	lng: number;
}

export interface RouteState {
	stops: Stop[];
	roundtrip: boolean;
	// parada elegida explícitamente como punto de partida (la app la mantiene en
	// stops[0]); null hasta que el usuario la elige, y sin ella no se crea el viaje
	originId: string | null;
	// parada elegida como punto de fin (la app la mantiene en el último lugar de
	// stops); null = el viaje termina donde convenga. Excluyente con roundtrip
	endId: string | null;
}

export type StopsAction =
	| { type: "add"; stop: Stop }
	| { type: "remove"; id: string }
	| { type: "makeOrigin"; id: string }
	| { type: "makeEnd"; id: string }
	| { type: "clearEnd" }
	| { type: "relabel"; id: string; label: string }
	| { type: "toggleRoundtrip" }
	| { type: "reset" }
	| { type: "hydrate"; state: RouteState };

// ~1e-4 grados ≈ 11 m: dos paradas más cerca que eso se consideran la misma dirección
const DUPLICATE_THRESHOLD_DEG = 1e-4;

function stopsReducer(state: RouteState, action: StopsAction): RouteState {
	switch (action.type) {
		case "add": {
			// el fin se mantiene último: las paradas nuevas entran antes que él
			const end = state.stops.find((s) => s.id === state.endId);
			if (!end) return { ...state, stops: [...state.stops, action.stop] };
			return { ...state, stops: [...state.stops.filter((s) => s !== end), action.stop, end] };
		}
		case "remove":
			return {
				...state,
				stops: state.stops.filter((s) => s.id !== action.id),
				originId: state.originId === action.id ? null : state.originId,
				// sin el fin, el viaje vuelve a terminar donde convenga
				endId: state.endId === action.id ? null : state.endId,
			};
		case "makeOrigin": {
			const stop = state.stops.find((s) => s.id === action.id);
			if (!stop) return state;
			return {
				...state,
				stops: [stop, ...state.stops.filter((s) => s.id !== action.id)],
				originId: stop.id,
				// el origen no puede ser fin
				endId: state.endId === stop.id ? null : state.endId,
			};
		}
		case "makeEnd": {
			// el origen no puede ser fin: eso ya es ida y vuelta
			if (action.id === state.originId) return state;
			const stop = state.stops.find((s) => s.id === action.id);
			if (!stop) return state;
			return {
				...state,
				stops: [...state.stops.filter((s) => s.id !== action.id), stop],
				endId: stop.id,
				// fin e ida y vuelta son excluyentes
				roundtrip: false,
			};
		}
		case "clearEnd":
			// "Quitar fin": el punto queda en la lista como una parada más
			return { ...state, endId: null };
		case "relabel":
			return {
				...state,
				stops: state.stops.map((s) => (s.id === action.id ? { ...s, label: action.label } : s)),
			};
		case "toggleRoundtrip":
			// tildar "Volver al punto de partida" quita el fin
			return { ...state, roundtrip: !state.roundtrip, endId: state.roundtrip ? state.endId : null };
		case "reset":
			return { stops: [], roundtrip: false, originId: null, endId: null };
		case "hydrate":
			return action.state;
	}
}

export function findNearStop<T extends { lat: number; lng: number }>(
	points: T[],
	lat: number,
	lng: number,
): T | undefined {
	return points.find(
		(p) =>
			Math.abs(p.lat - lat) < DUPLICATE_THRESHOLD_DEG &&
			Math.abs(p.lng - lng) < DUPLICATE_THRESHOLD_DEG,
	);
}

export function isNearDuplicate(stops: Stop[], lat: number, lng: number): boolean {
	return findNearStop(stops, lat, lng) !== undefined;
}

export function useStops(initialState: RouteState) {
	const [state, dispatch] = useReducer(stopsReducer, initialState);
	return { state, dispatch };
}
