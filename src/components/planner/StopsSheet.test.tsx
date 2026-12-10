import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { type RouteState, type Stop, useStops } from "@/hooks/useStops";
import type { TripResult } from "@/lib/osrm";
import { StopsSheet } from "./StopsSheet";

type SheetProps = ComponentProps<typeof StopsSheet>;

const ORIGIN: Stop = { id: "o", label: "Depósito Flores", lat: -34.63, lng: -58.46 };
const CAMINITO: Stop = { id: "c", label: "Caminito, La Boca", lat: -34.6393, lng: -58.3657 };
const CONGRESO: Stop = { id: "g", label: "Congreso, Balvanera", lat: -34.6098, lng: -58.3925 };
const CASA: Stop = { id: "h", label: "Casa, Palermo", lat: -34.58, lng: -58.42 };
const LABELS = [ORIGIN, CAMINITO, CONGRESO, CASA].map((s) => s.label);

// viaje calculado que visita las paradas en el orden en que están cargadas
function tripInLoadOrder(stops: Stop[]): TripResult {
	const legs = stops.slice(1).map(() => ({ duration: 600, distance: 3000 }));
	return {
		order: stops.map((_, i) => i),
		geometry: [],
		legs,
		totalDuration: legs.length * 600,
		totalDistance: legs.length * 3000,
	};
}

function sheetProps(overrides: Partial<SheetProps> = {}): SheetProps {
	return {
		mode: "edit",
		isPreview: false,
		stops: [],
		roundtrip: false,
		hasOrigin: false,
		hasEnd: false,
		trip: undefined,
		order: undefined,
		isFetching: false,
		isError: false,
		mapsLegs: [],
		history: [],
		startHistory: [],
		delivered: [],
		onToggleDelivered: vi.fn(),
		onShare: vi.fn(),
		onRetry: vi.fn(),
		onToggleRoundtrip: vi.fn(),
		onRemove: vi.fn(),
		onMakeOrigin: vi.fn(),
		onMakeEnd: vi.fn(),
		onClearEnd: vi.fn(),
		onCreateTrip: vi.fn(),
		onSaveTrip: vi.fn(),
		onEndTrip: vi.fn(),
		onLoadHistory: vi.fn(),
		onImportFile: vi.fn(),
		onUseMyLocation: vi.fn(),
		onPickStart: vi.fn(),
		...overrides,
	};
}

// viaje en curso (la lista arranca expandida) con el origen en stops[0]
function renderActiveTrip(stops: Stop[], overrides: Partial<SheetProps> = {}) {
	const trip = tripInLoadOrder(stops);
	render(
		<StopsSheet
			{...sheetProps({
				mode: "trip",
				stops,
				hasOrigin: true,
				trip,
				order: trip.order,
				...overrides,
			})}
		/>,
	);
}

// editor con el reducer real, cableado como en la pantalla del planner
function EditableSheet({ initial }: { initial: RouteState }) {
	const { state, dispatch } = useStops(initial);
	return (
		<StopsSheet
			{...sheetProps({
				stops: state.stops,
				roundtrip: state.roundtrip,
				hasOrigin: state.originId !== null,
				hasEnd: state.endId !== null,
				onToggleRoundtrip: () => dispatch({ type: "toggleRoundtrip" }),
				onRemove: (id) => dispatch({ type: "remove", id }),
				onMakeOrigin: (id) => dispatch({ type: "makeOrigin", id }),
				onMakeEnd: (id) => dispatch({ type: "makeEnd", id }),
				onClearEnd: () => dispatch({ type: "clearEnd" }),
			})}
		/>
	);
}

async function renderEditor(initial: Partial<RouteState> = {}) {
	const user = userEvent.setup();
	render(
		<EditableSheet
			initial={{
				stops: [ORIGIN, CAMINITO, CONGRESO],
				roundtrip: false,
				originId: ORIGIN.id,
				endId: null,
				...initial,
			}}
		/>,
	);
	await user.click(screen.getByRole("button", { name: "Expandir panel" }));
	return user;
}

// labels de las paradas en el orden en que se listan
function listedLabels(): (string | undefined)[] {
	return screen
		.getAllByRole("listitem")
		.map((li) => LABELS.find((label) => li.textContent?.includes(label)));
}

function stopRow(label: string): HTMLElement {
	const row = screen.getAllByRole("listitem").find((li) => li.textContent?.includes(label));
	if (!row) throw new Error(`No se lista la parada ${label}`);
	return row;
}

describe("StopsSheet", () => {
	describe("on an active trip without an end point", () => {
		it("should count every stop but the origin and suggest the next one in visit order", () => {
			renderActiveTrip([ORIGIN, CAMINITO, CONGRESO]);

			expect(screen.getByText("Entregadas 0 de 2")).toBeInTheDocument();
			expect(screen.getAllByRole("checkbox")).toHaveLength(2);
			expect(within(stopRow(ORIGIN.label)).queryByRole("checkbox")).not.toBeInTheDocument();
			expect(screen.getByRole("link", { name: /Ir a la próxima parada/ })).toHaveTextContent(
				CAMINITO.label,
			);
		});

		it("should celebrate without a next stop once everything was delivered", () => {
			renderActiveTrip([ORIGIN, CAMINITO, CONGRESO], { delivered: [1, 2] });

			expect(screen.getByText("Entregadas 2 de 2")).toBeInTheDocument();
			expect(screen.getByText(/¡Todas las paradas entregadas!/)).toBeInTheDocument();
			expect(screen.queryByText(/Ir a la próxima parada/)).not.toBeInTheDocument();
		});
	});

	describe("on an active trip with an end point", () => {
		it("should list the end last, labelled Fin and not Origen", () => {
			renderActiveTrip([ORIGIN, CAMINITO, CASA], { hasEnd: true });

			expect(listedLabels()).toEqual([ORIGIN.label, CAMINITO.label, CASA.label]);
			const end = stopRow(CASA.label);
			expect(within(end).getByText("Fin")).toBeInTheDocument();
			expect(within(end).queryByText("Origen")).not.toBeInTheDocument();
			expect(within(stopRow(ORIGIN.label)).queryByText("Fin")).not.toBeInTheDocument();
		});

		it("should not offer a delivered checkbox for the end nor count it", () => {
			renderActiveTrip([ORIGIN, CAMINITO, CONGRESO, CASA], { hasEnd: true });

			expect(screen.getByText("Entregadas 0 de 2")).toBeInTheDocument();
			expect(screen.getAllByRole("checkbox")).toHaveLength(2);
			expect(within(stopRow(CASA.label)).queryByRole("checkbox")).not.toBeInTheDocument();
			// mientras queden entregas, la próxima es una entrega y no el fin
			expect(screen.getByRole("link", { name: /Ir a la próxima parada/ })).toHaveTextContent(
				CAMINITO.label,
			);
		});

		it("should suggest the end as the next stop once every delivery is done", () => {
			renderActiveTrip([ORIGIN, CAMINITO, CONGRESO, CASA], { hasEnd: true, delivered: [1, 2] });

			expect(screen.getByText("Entregadas 2 de 2")).toBeInTheDocument();
			expect(screen.getByText(/¡Todas las paradas entregadas!/)).toBeInTheDocument();
			expect(screen.getByRole("link", { name: /Ir a la próxima parada/ })).toHaveTextContent(
				CASA.label,
			);
			expect(screen.getByRole("button", { name: "Terminar viaje" })).toBeInTheDocument();
		});
	});

	describe("editing the end point", () => {
		it("should mark any point but the origin as the end and list it last", async () => {
			// Given
			const user = await renderEditor();
			expect(within(stopRow(ORIGIN.label)).queryByText("Terminar acá")).not.toBeInTheDocument();

			// When
			await user.click(
				screen.getByRole("button", { name: `Terminar la ruta en ${CAMINITO.label}` }),
			);

			// Then
			expect(listedLabels()).toEqual([ORIGIN.label, CONGRESO.label, CAMINITO.label]);
			const end = stopRow(CAMINITO.label);
			expect(within(end).getByText("Fin")).toBeInTheDocument();
			expect(within(end).queryByText("Terminar acá")).not.toBeInTheDocument();
			expect(within(stopRow(CONGRESO.label)).getByText("Terminar acá")).toBeInTheDocument();
			expect(within(stopRow(ORIGIN.label)).getByText("Origen")).toBeInTheDocument();
		});

		it("should keep the end and the roundtrip mutually exclusive", async () => {
			// Given
			const user = await renderEditor({ roundtrip: true });
			const roundtrip = screen.getByRole("checkbox", { name: "Volver al punto de partida" });
			expect(roundtrip).toBeChecked();

			// When: marcar un fin destilda la vuelta
			await user.click(
				screen.getByRole("button", { name: `Terminar la ruta en ${CAMINITO.label}` }),
			);

			// Then
			expect(roundtrip).not.toBeChecked();
			expect(within(stopRow(CAMINITO.label)).getByText("Fin")).toBeInTheDocument();

			// When: tildar la vuelta quita el fin
			await user.click(roundtrip);

			// Then
			expect(roundtrip).toBeChecked();
			expect(screen.queryByText("Fin")).not.toBeInTheDocument();
			expect(within(stopRow(CAMINITO.label)).getByText("Terminar acá")).toBeInTheDocument();
		});

		it("should leave the trip without an end when the end point is deleted", async () => {
			// Given
			const user = await renderEditor();
			await user.click(
				screen.getByRole("button", { name: `Terminar la ruta en ${CAMINITO.label}` }),
			);

			// When
			await user.click(screen.getByRole("button", { name: `Eliminar ${CAMINITO.label}` }));

			// Then
			expect(listedLabels()).toEqual([ORIGIN.label, CONGRESO.label]);
			expect(screen.queryByText("Fin")).not.toBeInTheDocument();
			expect(within(stopRow(CONGRESO.label)).getByText("Terminar acá")).toBeInTheDocument();
		});

		it("should clear the end with Quitar fin and keep the point", async () => {
			// Given
			const user = await renderEditor();
			await user.click(
				screen.getByRole("button", { name: `Terminar la ruta en ${CAMINITO.label}` }),
			);

			// When
			await user.click(screen.getByRole("button", { name: "Quitar fin" }));

			// Then
			expect(screen.queryByText("Fin")).not.toBeInTheDocument();
			expect(screen.queryByRole("button", { name: "Quitar fin" })).not.toBeInTheDocument();
			expect(listedLabels()).toEqual([ORIGIN.label, CONGRESO.label, CAMINITO.label]);
			expect(within(stopRow(CAMINITO.label)).getByText("Terminar acá")).toBeInTheDocument();
		});
	});
});
