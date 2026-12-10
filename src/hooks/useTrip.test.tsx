import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { TripResult } from "@/lib/osrm";
import type { Stop } from "./useStops";
import { currentVisitOrder, useTrip } from "./useTrip";

const STOPS: Stop[] = [
	{ id: "a", label: "Origen", lat: -34.6, lng: -58.38 },
	{ id: "b", label: "Parada", lat: -34.65, lng: -58.4 },
	{ id: "c", label: "Otra", lat: -34.7, lng: -58.5 },
];

// con esta matriz el orden óptimo sin fin es 0 → 2 → 1
const TABLE_REORDER = {
	code: "Ok",
	durations: [
		[0, 1000, 100],
		[1000, 0, 1000],
		[150, 100, 0],
	],
};

const ROUTE_OK = {
	code: "Ok",
	routes: [
		{
			duration: 1800,
			distance: 10000,
			geometry: { coordinates: [[-58.38, -34.6]] },
			legs: [
				{ duration: 900, distance: 5000 },
				{ duration: 900, distance: 5000 },
			],
		},
	],
};

function stubOsrm() {
	const mock = vi.fn().mockImplementation((input: URL | string) => {
		const body = String(input).includes("/table/") ? TABLE_REORDER : ROUTE_OK;
		return Promise.resolve({ ok: true, json: () => Promise.resolve(body) });
	});
	vi.stubGlobal("fetch", mock);
	return mock;
}

function makeWrapper() {
	const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return ({ children }: { children: ReactNode }) => (
		<QueryClientProvider client={client}>{children}</QueryClientProvider>
	);
}

afterEach(() => {
	vi.unstubAllGlobals();
});

describe("useTrip", () => {
	it("should calculate a trip without an end as before", async () => {
		// Given
		stubOsrm();

		// When
		const { result } = renderHook(() => useTrip(STOPS, false), { wrapper: makeWrapper() });

		// Then
		await waitFor(() => expect(result.current.data?.order).toEqual([0, 2, 1]));
	});

	it("should recalculate with the last stop pinned when the trip gains an end", async () => {
		// Given
		stubOsrm();
		const { result, rerender } = renderHook(
			({ fixedEnd }: { fixedEnd: boolean }) => useTrip(STOPS, false, fixedEnd),
			{ wrapper: makeWrapper(), initialProps: { fixedEnd: false } },
		);
		await waitFor(() => expect(result.current.data?.order).toEqual([0, 2, 1]));

		// When
		rerender({ fixedEnd: true });

		// Then
		await waitFor(() => expect(result.current.data?.order).toEqual([0, 1, 2]));
	});
});

describe("currentVisitOrder", () => {
	function tripWithOrder(order: number[]): TripResult {
		return { order, geometry: [], legs: [], totalDuration: 0, totalDistance: 0 };
	}

	it("should apply the calculated order when it belongs to the current stops", () => {
		expect(currentVisitOrder(tripWithOrder([0, 2, 1]), 3, false)).toEqual([0, 2, 1]);
	});

	it("should drop an order calculated for another number of stops", () => {
		expect(currentVisitOrder(tripWithOrder([0, 1]), 3, false)).toBeUndefined();
		expect(currentVisitOrder(undefined, 3, false)).toBeUndefined();
	});

	it("should drop an order that does not visit the end last while it is recalculated", () => {
		expect(currentVisitOrder(tripWithOrder([0, 2, 1]), 3, true)).toBeUndefined();
		expect(currentVisitOrder(tripWithOrder([0, 1, 2]), 3, true)).toEqual([0, 1, 2]);
	});
});
