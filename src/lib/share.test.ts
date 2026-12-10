import type { RouteState } from "@/hooks/useStops";
import {
	decodeRouteState,
	encodeRouteState,
	fromRoutePayload,
	MAX_SHARED_STOPS,
	sameRoute,
	toRoutePayload,
} from "./share";

function makeState(overrides: Partial<RouteState> = {}): RouteState {
	return {
		stops: [
			{ id: "a", label: "Obelisco", lat: -34.6037, lng: -58.3816 },
			{ id: "b", label: "Caminito", lat: -34.6393, lng: -58.3657 },
		],
		roundtrip: false,
		originId: "a",
		endId: null,
		...overrides,
	};
}

describe("toRoutePayload", () => {
	it("should round coordinates to 5 decimals", () => {
		const state = makeState({
			stops: [{ id: "a", label: "X", lat: -34.60371234, lng: -58.38165678 }],
		});

		const payload = toRoutePayload(state);

		expect(payload.s[0]).toEqual([-34.60371, -58.38166, "X"]);
	});
});

describe("encodeRouteState / decodeRouteState", () => {
	it("should survive a round-trip preserving stops and roundtrip flag", () => {
		const state = makeState({ roundtrip: true });

		const decoded = decodeRouteState(encodeRouteState(state));

		expect(decoded).toBeDefined();
		expect(decoded?.roundtrip).toBe(true);
		expect(decoded?.stops.map((s) => s.label)).toEqual(["Obelisco", "Caminito"]);
		expect(decoded?.stops[0].lat).toBeCloseTo(-34.6037, 4);
		expect(decoded?.stops[0].lng).toBeCloseTo(-58.3816, 4);
	});

	it("should generate fresh ids for decoded stops", () => {
		const decoded = decodeRouteState(encodeRouteState(makeState()));

		expect(decoded?.stops[0].id).not.toBe("a");
		expect(decoded?.stops[0].id).not.toBe(decoded?.stops[1].id);
	});

	it("should mark the first decoded stop as the origin", () => {
		const decoded = decodeRouteState(encodeRouteState(makeState()));

		expect(decoded).toBeDefined();
		expect(decoded?.originId).toBe(decoded?.stops[0].id);
	});

	it("should return undefined for garbage input", () => {
		expect(decodeRouteState("no-es-un-payload")).toBeUndefined();
		expect(decodeRouteState("")).toBeUndefined();
	});
});

describe("fromRoutePayload", () => {
	it("should reject non-objects and wrong versions", () => {
		expect(fromRoutePayload(null)).toBeUndefined();
		expect(fromRoutePayload("x")).toBeUndefined();
		expect(fromRoutePayload({ v: 2, rt: false, s: [] })).toBeUndefined();
	});

	it("should reject more stops than the shared limit", () => {
		const s = Array.from({ length: MAX_SHARED_STOPS + 1 }, (_, i) => [-34, -58, `P${i}`]);

		expect(fromRoutePayload({ v: 1, rt: false, s })).toBeUndefined();
	});

	it("should reject out-of-range coordinates", () => {
		expect(fromRoutePayload({ v: 1, rt: false, s: [[-91, -58, "X"]] })).toBeUndefined();
		expect(fromRoutePayload({ v: 1, rt: false, s: [[-34, 181, "X"]] })).toBeUndefined();
		expect(fromRoutePayload({ v: 1, rt: false, s: [[Number.NaN, -58, "X"]] })).toBeUndefined();
	});

	it("should reject labels over the maximum length", () => {
		const s = [[-34, -58, "x".repeat(201)]];

		expect(fromRoutePayload({ v: 1, rt: false, s })).toBeUndefined();
	});

	it("should treat any non-true rt as one-way", () => {
		const decoded = fromRoutePayload({ v: 1, rt: "yes", s: [[-34, -58, "X"]] });

		expect(decoded?.roundtrip).toBe(false);
	});
});

describe("sameRoute", () => {
	it("should ignore stop ids and compare coordinates and labels", () => {
		const a = makeState();
		const b = makeState({
			stops: a.stops.map((s) => ({ ...s, id: crypto.randomUUID() })),
		});

		expect(sameRoute(a, b)).toBe(true);
	});

	it("should detect a changed coordinate", () => {
		const a = makeState();
		const b = makeState({
			stops: [a.stops[0], { ...a.stops[1], lat: a.stops[1].lat + 0.01 }],
		});

		expect(sameRoute(a, b)).toBe(false);
	});
});

// makeState con la última parada (Caminito) marcada como fin
function makeStateWithEnd(): RouteState {
	return makeState({ endId: "b" });
}

describe("route format without an end", () => {
	it("should encode to exactly the same JSON and link as before the end point existed", () => {
		const state = makeState();

		expect(JSON.stringify(toRoutePayload(state))).toBe(
			'{"v":1,"rt":false,"s":[[-34.6037,-58.3816,"Obelisco"],[-34.6393,-58.3657,"Caminito"]]}',
		);
		expect(encodeRouteState(state)).toBe(
			"N4IgbiBcCMA0ICcAuUBmBDANgZwKb2ygG0iBaAZgBYA6ANgAZyB2WUgVgA5ryPpb4A8gCNcmAJbYAxgHsQAXVhkqdcgE5yrTt1psWIAMLoAtmIB2YpLLlyAvkA",
		);
	});

	it("should decode a payload without e as a trip without end", () => {
		const decoded = fromRoutePayload({
			v: 1,
			rt: false,
			s: [
				[-34, -58, "A"],
				[-34.1, -58.1, "B"],
			],
		});

		expect(decoded?.endId).toBeNull();
	});

	it("should open a link created before the end point existed, without end", () => {
		// enlace generado por la versión anterior a partir de makeState()
		const decoded = decodeRouteState(
			"N4IgbiBcCMA0ICcAuUBmBDANgZwKb2ygG0iBaAZgBYA6ANgAZyB2WUgVgA5ryPpb4A8gCNcmAJbYAxgHsQAXVhkqdcgE5yrTt1psWIAMLoAtmIB2YpLLlyAvkA",
		);

		expect(decoded?.stops.map((s) => s.label)).toEqual(["Obelisco", "Caminito"]);
		expect(decoded?.roundtrip).toBe(false);
		expect(decoded?.endId).toBeNull();
	});
});

describe("route format with an end", () => {
	it("should add e: true after the stops when the last stop is the end", () => {
		expect(JSON.stringify(toRoutePayload(makeStateWithEnd()))).toBe(
			'{"v":1,"rt":false,"s":[[-34.6037,-58.3816,"Obelisco"],[-34.6393,-58.3657,"Caminito"]],"e":true}',
		);
	});

	it("should not add e when there are fewer than 2 stops", () => {
		const state = makeState({
			stops: [{ id: "a", label: "Obelisco", lat: -34.6037, lng: -58.3816 }],
			originId: null,
			endId: "a",
		});

		expect(toRoutePayload(state)).not.toHaveProperty("e");
	});

	it("should not add e when the trip is a roundtrip, matching the decoder", () => {
		const state = makeState({ endId: "b", roundtrip: true });

		expect(JSON.stringify(toRoutePayload(state))).toBe(
			'{"v":1,"rt":true,"s":[[-34.6037,-58.3816,"Obelisco"],[-34.6393,-58.3657,"Caminito"]]}',
		);
	});

	it("should survive a round-trip marking the last decoded stop as the end", () => {
		const decoded = decodeRouteState(encodeRouteState(makeStateWithEnd()));

		expect(decoded?.stops.map((s) => s.label)).toEqual(["Obelisco", "Caminito"]);
		expect(decoded?.endId).toBe(decoded?.stops[1].id);
		expect(decoded?.originId).toBe(decoded?.stops[0].id);
		expect(decoded?.roundtrip).toBe(false);
	});

	it("should decode e with a value other than true as no end", () => {
		const s = [
			[-34, -58, "A"],
			[-34.1, -58.1, "B"],
		];

		for (const e of [1, "true", false, null, {}]) {
			expect(fromRoutePayload({ v: 1, rt: false, s, e })?.endId).toBeNull();
		}
	});

	it("should decode e: true with fewer than 2 stops as no end", () => {
		const decoded = fromRoutePayload({ v: 1, rt: false, s: [[-34, -58, "A"]], e: true });

		expect(decoded?.stops).toHaveLength(1);
		expect(decoded?.endId).toBeNull();
	});

	it("should keep the roundtrip and drop the end when a payload claims both", () => {
		const decoded = fromRoutePayload({
			v: 1,
			rt: true,
			s: [
				[-34, -58, "A"],
				[-34.1, -58.1, "B"],
			],
			e: true,
		});

		expect(decoded?.roundtrip).toBe(true);
		expect(decoded?.endId).toBeNull();
	});

	it("should tell a trip with an end apart from the same stops without one", () => {
		expect(sameRoute(makeStateWithEnd(), makeState())).toBe(false);
		expect(sameRoute(makeStateWithEnd(), makeStateWithEnd())).toBe(true);
	});
});
