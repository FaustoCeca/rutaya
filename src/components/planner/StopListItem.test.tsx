import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StopListItem } from "./StopListItem";

const STOP = { id: "a", label: "Caminito, La Boca", lat: -34.63, lng: -58.36 };

function renderItem(overrides: Partial<Parameters<typeof StopListItem>[0]> = {}) {
	const onToggleDelivered = vi.fn();
	const onRemove = vi.fn();
	const onMakeOrigin = vi.fn();
	const onMakeEnd = vi.fn();
	const onClearEnd = vi.fn();
	render(
		<ul>
			<StopListItem
				stop={STOP}
				visitNumber={2}
				isOrigin={false}
				isEnd={false}
				leg={undefined}
				readonly={false}
				deliverable={false}
				delivered={false}
				onToggleDelivered={onToggleDelivered}
				onRemove={onRemove}
				onMakeOrigin={onMakeOrigin}
				onMakeEnd={onMakeEnd}
				onClearEnd={onClearEnd}
				{...overrides}
			/>
		</ul>,
	);
	return { onToggleDelivered, onRemove, onMakeOrigin, onMakeEnd, onClearEnd };
}

afterEach(() => {
	vi.clearAllMocks();
});

describe("StopListItem", () => {
	it("should toggle the delivery by tapping anywhere on the row", async () => {
		// Given
		const user = userEvent.setup();
		const { onToggleDelivered } = renderItem({ readonly: true, deliverable: true });

		// When: el toque cae sobre el texto, no sobre el checkbox
		await user.click(screen.getByText("Caminito, La Boca"));

		// Then
		expect(onToggleDelivered).toHaveBeenCalledTimes(1);
		expect(
			screen.getByRole("checkbox", { name: "Entregada: Caminito, La Boca" }),
		).toBeInTheDocument();
	});

	it("should render a delivered stop checked and crossed out", () => {
		renderItem({ readonly: true, deliverable: true, delivered: true });

		expect(screen.getByRole("checkbox", { name: "Entregada: Caminito, La Boca" })).toBeChecked();
		expect(screen.getByText("Caminito, La Boca")).toHaveClass("line-through");
	});

	it("should not offer the delivery toggle when the stop is not deliverable", () => {
		// origen de un viaje en curso, o preview de un viaje recibido
		renderItem({ readonly: true, deliverable: false });

		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
		expect(screen.queryByRole("button")).not.toBeInTheDocument();
	});

	it("should keep the edit actions without any delivery toggle in edit mode", () => {
		renderItem({ readonly: false, deliverable: false });

		expect(screen.getByRole("button", { name: /Empezar la ruta desde/ })).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "Eliminar Caminito, La Boca" })).toBeInTheDocument();
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
	});

	describe("with the end point", () => {
		it("should offer Terminar acá next to Empezar acá and mark the point as the end", async () => {
			// Given
			const user = userEvent.setup();
			const { onMakeEnd, onMakeOrigin } = renderItem();
			const endHere = screen.getByRole("button", {
				name: "Terminar la ruta en Caminito, La Boca",
			});

			// When
			await user.click(endHere);

			// Then
			expect(endHere).toHaveTextContent("Terminar acá");
			expect(
				screen.getByRole("button", { name: "Empezar la ruta desde Caminito, La Boca" }),
			).toHaveTextContent("Empezar acá");
			expect(onMakeEnd).toHaveBeenCalledTimes(1);
			expect(onMakeOrigin).not.toHaveBeenCalled();
		});

		it("should never offer Terminar acá on the origin", () => {
			renderItem({ isOrigin: true });

			expect(screen.getByText("Origen")).toBeInTheDocument();
			expect(screen.queryByText("Terminar acá")).not.toBeInTheDocument();
			expect(
				screen.getByRole("button", { name: "Eliminar Caminito, La Boca" }),
			).toBeInTheDocument();
		});

		it("should label the end Fin and offer Quitar fin instead of Terminar acá", async () => {
			// Given
			const user = userEvent.setup();
			const { onClearEnd, onRemove } = renderItem({
				isEnd: true,
				visitNumber: 3,
				leg: { duration: 600, distance: 3000 },
			});

			// When
			await user.click(screen.getByRole("button", { name: "Quitar fin" }));

			// Then
			expect(screen.getByText("Fin")).toBeInTheDocument();
			expect(screen.queryByText("Origen")).not.toBeInTheDocument();
			// el tramo que llega al fin se sigue mostrando
			expect(screen.getByRole("listitem")).toHaveTextContent("+10 min · 3 km");
			expect(screen.queryByText("Terminar acá")).not.toBeInTheDocument();
			expect(onClearEnd).toHaveBeenCalledTimes(1);
			expect(onRemove).not.toHaveBeenCalled();
		});

		it("should show the end without actions nor delivery toggle on a confirmed trip", () => {
			renderItem({ isEnd: true, readonly: true, deliverable: false });

			expect(screen.getByText("Fin")).toBeInTheDocument();
			expect(screen.queryByRole("button")).not.toBeInTheDocument();
			expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
		});
	});
});
