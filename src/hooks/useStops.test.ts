import { act, renderHook } from "@testing-library/react";
import { findNearStop, isNearDuplicate, type RouteState, type Stop, useStops } from "./useStops";

function stop(id: string, lat: number, lng: number): Stop {
	return { id, label: `Parada ${id}`, lat, lng };
}

const EMPTY: RouteState = { stops: [], roundtrip: false, originId: null, endId: null };

describe("isNearDuplicate", () => {
	it("should flag a point within ~11 m of an existing stop", () => {
		const stops = [stop("a", -34.6, -58.38)];

		expect(isNearDuplicate(stops, -34.60005, -58.38005)).toBe(true);
	});

	it("should accept a point farther away", () => {
		const stops = [stop("a", -34.6, -58.38)];

		expect(isNearDuplicate(stops, -34.601, -58.38)).toBe(false);
		expect(isNearDuplicate([], -34.6, -58.38)).toBe(false);
	});
});

describe("findNearStop", () => {
	it("should return the stop within ~11 m", () => {
		const stops = [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4)];

		expect(findNearStop(stops, -34.70005, -58.40005)?.id).toBe("b");
	});

	it("should return undefined when nothing is near", () => {
		const stops = [stop("a", -34.6, -58.38)];

		expect(findNearStop(stops, -34.601, -58.38)).toBeUndefined();
	});
});

describe("useStops reducer", () => {
	it("should append stops on add", () => {
		const { result } = renderHook(() => useStops(EMPTY));

		act(() => result.current.dispatch({ type: "add", stop: stop("a", -34.6, -58.38) }));
		act(() => result.current.dispatch({ type: "add", stop: stop("b", -34.7, -58.4) }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "b"]);
	});

	it("should remove a stop by id", () => {
		const initial = {
			stops: [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4)],
			roundtrip: false,
			originId: null,
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "remove", id: "a" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["b"]);
	});

	it("should clear the origin when the origin stop is removed", () => {
		const initial = {
			stops: [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4)],
			roundtrip: false,
			originId: "a",
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "remove", id: "a" }));

		expect(result.current.state.originId).toBeNull();
	});

	it("should keep the origin when another stop is removed", () => {
		const initial = {
			stops: [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4)],
			roundtrip: false,
			originId: "a",
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "remove", id: "b" }));

		expect(result.current.state.originId).toBe("a");
	});

	it("should move the chosen stop to the front and mark it as origin on makeOrigin", () => {
		const initial = {
			stops: [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4), stop("c", -34.8, -58.5)],
			roundtrip: false,
			originId: null,
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "makeOrigin", id: "c" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["c", "a", "b"]);
		expect(result.current.state.originId).toBe("c");
	});

	it("should ignore makeOrigin for an unknown id", () => {
		const initial: RouteState = {
			stops: [stop("a", -34.6, -58.38)],
			roundtrip: false,
			originId: null,
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "makeOrigin", id: "zzz" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a"]);
		expect(result.current.state.originId).toBeNull();
	});

	it("should relabel only the matching stop", () => {
		const initial = {
			stops: [stop("a", -34.6, -58.38), stop("b", -34.7, -58.4)],
			roundtrip: false,
			originId: null,
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "relabel", id: "b", label: "Nueva" }));

		expect(result.current.state.stops.map((s) => s.label)).toEqual(["Parada a", "Nueva"]);
	});

	it("should toggle roundtrip", () => {
		const { result } = renderHook(() => useStops(EMPTY));

		act(() => result.current.dispatch({ type: "toggleRoundtrip" }));

		expect(result.current.state.roundtrip).toBe(true);
	});

	it("should reset to an empty one-way state without origin", () => {
		const initial: RouteState = {
			stops: [stop("a", -34.6, -58.38)],
			roundtrip: true,
			originId: "a",
			endId: null,
		};
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "reset" }));

		expect(result.current.state).toEqual(EMPTY);
	});

	it("should replace the whole state on hydrate", () => {
		const { result } = renderHook(() => useStops(EMPTY));
		const next: RouteState = {
			stops: [stop("z", -34.9, -58.6)],
			roundtrip: true,
			originId: "z",
			endId: null,
		};

		act(() => result.current.dispatch({ type: "hydrate", state: next }));

		expect(result.current.state).toEqual(next);
	});

	it("should keep behaving as before when the trip has no end", () => {
		const { result } = renderHook(() => useStops(EMPTY));

		act(() => result.current.dispatch({ type: "add", stop: stop("a", -34.6, -58.38) }));
		act(() => result.current.dispatch({ type: "add", stop: stop("b", -34.7, -58.4) }));
		act(() => result.current.dispatch({ type: "add", stop: stop("c", -34.8, -58.5) }));
		act(() => result.current.dispatch({ type: "makeOrigin", id: "b" }));
		act(() => result.current.dispatch({ type: "toggleRoundtrip" }));
		act(() => result.current.dispatch({ type: "remove", id: "a" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["b", "c"]);
		expect(result.current.state.roundtrip).toBe(true);
		expect(result.current.state.originId).toBe("b");
		expect(result.current.state.endId).toBeNull();
	});
});

describe("useStops reducer with an end point", () => {
	// a es el origen; b, c y d son paradas
	function withOrigin(overrides: Partial<RouteState> = {}): RouteState {
		return {
			stops: [
				stop("a", -34.6, -58.38),
				stop("b", -34.7, -58.4),
				stop("c", -34.8, -58.5),
				stop("d", -34.9, -58.6),
			],
			roundtrip: false,
			originId: "a",
			endId: null,
			...overrides,
		};
	}

	it("should move the chosen stop to the last place and mark it as end on makeEnd", () => {
		const { result } = renderHook(() => useStops(withOrigin()));

		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "c", "d", "b"]);
		expect(result.current.state.endId).toBe("b");
		expect(result.current.state.originId).toBe("a");
	});

	it("should untick the roundtrip when an end is marked", () => {
		const { result } = renderHook(() => useStops(withOrigin({ roundtrip: true })));

		act(() => result.current.dispatch({ type: "makeEnd", id: "c" }));

		expect(result.current.state.roundtrip).toBe(false);
		expect(result.current.state.endId).toBe("c");
	});

	it("should clear the end when the roundtrip is ticked", () => {
		const initial = withOrigin({
			stops: withOrigin()
				.stops.filter((s) => s.id !== "b")
				.concat(stop("b", -34.7, -58.4)),
			endId: "b",
		});
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "toggleRoundtrip" }));

		expect(result.current.state.roundtrip).toBe(true);
		expect(result.current.state.endId).toBeNull();
		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "c", "d", "b"]);
	});

	it("should not let the origin be the end", () => {
		const initial = withOrigin();
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "makeEnd", id: "a" }));

		expect(result.current.state).toEqual(initial);
	});

	it("should ignore makeEnd for an unknown id", () => {
		const initial = withOrigin();
		const { result } = renderHook(() => useStops(initial));

		act(() => result.current.dispatch({ type: "makeEnd", id: "zzz" }));

		expect(result.current.state).toEqual(initial);
	});

	it("should clear the end when the end stop is removed", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "remove", id: "b" }));

		expect(result.current.state.endId).toBeNull();
		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "c", "d"]);
	});

	it("should keep the end when another stop is removed", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "remove", id: "c" }));

		expect(result.current.state.endId).toBe("b");
		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "d", "b"]);
	});

	it("should add new stops before the end so it stays last", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "add", stop: stop("e", -35, -58.7) }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "c", "d", "e", "b"]);
		expect(result.current.state.endId).toBe("b");
	});

	it("should keep the end last when another stop becomes the origin", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "makeOrigin", id: "d" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["d", "a", "c", "b"]);
		expect(result.current.state.endId).toBe("b");
	});

	it("should clear the end when the end stop becomes the origin", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "makeOrigin", id: "b" }));

		expect(result.current.state.stops.map((s) => s.id)).toEqual(["b", "a", "c", "d"]);
		expect(result.current.state.originId).toBe("b");
		expect(result.current.state.endId).toBeNull();
	});

	it("should clear the end and keep the point in place on clearEnd", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "clearEnd" }));

		expect(result.current.state.endId).toBeNull();
		expect(result.current.state.stops.map((s) => s.id)).toEqual(["a", "c", "d", "b"]);
		expect(result.current.state.originId).toBe("a");
		expect(result.current.state.roundtrip).toBe(false);
	});

	it("should clear the end on reset", () => {
		const { result } = renderHook(() => useStops(withOrigin()));
		act(() => result.current.dispatch({ type: "makeEnd", id: "b" }));

		act(() => result.current.dispatch({ type: "reset" }));

		expect(result.current.state).toEqual(EMPTY);
	});
});
