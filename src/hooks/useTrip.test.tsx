import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import type { Stop } from "./useStops";
import { useTrip } from "./useTrip";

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
