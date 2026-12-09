import { solveTripOrder, tourCost } from "./tsp";

// matriz determinista pseudoaleatoria (LCG) con asimetría, tiempos 60-1860 s
function seededMatrix(n: number, seed: number): number[][] {
	let s = seed;
	const rand = () => {
		s = (s * 1664525 + 1013904223) % 2 ** 32;
		return s / 2 ** 32;
	};
	return Array.from({ length: n }, (_, i) =>
		Array.from({ length: n }, (_, j) => (i === j ? 0 : 60 + Math.floor(rand() * 1800))),
	);
}

// referencia exacta independiente para validar el solver; con fixedEnd la
// última parada queda fija al final y solo se permutan las del medio
function optimalCost(d: number[][], roundtrip: boolean, fixedEnd = false): number {
	const last = d.length - 1;
	const rest = Array.from({ length: fixedEnd ? last - 1 : last }, (_, i) => i + 1);
	let best = Number.POSITIVE_INFINITY;
	const permute = (k: number) => {
		if (k === rest.length) {
			const seq = fixedEnd ? [0, ...rest, last] : [0, ...rest];
			best = Math.min(best, tourCost(seq, d, roundtrip));
			return;
		}
		for (let i = k; i < rest.length; i++) {
			[rest[k], rest[i]] = [rest[i], rest[k]];
			permute(k + 1);
			[rest[k], rest[i]] = [rest[i], rest[k]];
		}
	};
	permute(0);
	return best;
}

function circleMatrix(n: number): number[][] {
	const points = Array.from({ length: n }, (_, k) => {
		const angle = (2 * Math.PI * k) / n;
		return [Math.cos(angle), Math.sin(angle)];
	});
	return points.map(([x1, y1]) => points.map(([x2, y2]) => Math.hypot(x2 - x1, y2 - y1)));
}

describe("solveTripOrder", () => {
	it("should return trivial orders for 1 and 2 stops", () => {
		expect(solveTripOrder([[0]], false)).toEqual([0]);
		expect(
			solveTripOrder(
				[
					[0, 5],
					[5, 0],
				],
				false,
			),
		).toEqual([0, 1]);
	});

	it("should always start at the origin and visit every stop exactly once", () => {
		const d = seededMatrix(12, 42);

		const seq = solveTripOrder(d, false);

		expect(seq[0]).toBe(0);
		expect([...seq].sort((a, b) => a - b)).toEqual(Array.from({ length: 12 }, (_, i) => i));
	});

	it("should find the exact optimum below 10 stops", () => {
		const crafted = [
			[0, 1000, 100],
			[1000, 0, 1000],
			[150, 100, 0],
		];
		expect(solveTripOrder(crafted, false)).toEqual([0, 2, 1]);

		const d = seededMatrix(8, 7);
		expect(tourCost(solveTripOrder(d, false), d, false)).toBe(optimalCost(d, false));
		expect(tourCost(solveTripOrder(d, true), d, true)).toBe(optimalCost(d, true));
	});

	it("should account for the return leg when choosing a roundtrip order", () => {
		// abierto conviene terminar en 2; en circuito la vuelta 2→0 es carísima
		const d = [
			[0, 10, 11],
			[10, 0, 2],
			[100, 2, 0],
		];

		expect(solveTripOrder(d, false)).toEqual([0, 1, 2]);
		expect(solveTripOrder(d, true)).toEqual([0, 2, 1]);
	});

	it("should stay within 5% of the optimum on heuristic-sized trips", () => {
		const d = seededMatrix(10, 123);

		const cost = tourCost(solveTripOrder(d, false), d, false);

		expect(cost).toBeLessThanOrEqual(optimalCost(d, false) * 1.05);
	});

	it("should follow the ring on points laid out in a circle", () => {
		const n = 12;
		const d = circleMatrix(n);
		const chord = 2 * Math.sin(Math.PI / n);

		const openCost = tourCost(solveTripOrder(d, false), d, false);
		const loopCost = tourCost(solveTripOrder(d, true), d, true);

		// el óptimo es recorrer el anillo en orden: n-1 cuerdas (abierto) o n (circuito)
		expect(openCost).toBeCloseTo((n - 1) * chord, 9);
		expect(loopCost).toBeCloseTo(n * chord, 9);
	});

	it("should solve the 30-stop maximum fast", () => {
		const d = seededMatrix(30, 999);

		const startedAt = performance.now();
		const seq = solveTripOrder(d, false);
		const elapsed = performance.now() - startedAt;

		expect([...seq].sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i));
		// el orden ingenuo (0,1,2,...) es la cota mínima de sensatez
		const naive = Array.from({ length: 30 }, (_, i) => i);
		expect(tourCost(seq, d, false)).toBeLessThan(tourCost(naive, d, false));
		expect(elapsed).toBeLessThan(250);
	});

	it("should keep the same orders as before when there is no fixed end", () => {
		// órdenes que devolvía el solver antes de existir el punto de fin
		expect(solveTripOrder(seededMatrix(8, 7), false)).toEqual([0, 5, 6, 7, 2, 4, 3, 1]);
		expect(solveTripOrder(seededMatrix(12, 42), false)).toEqual([
			0, 2, 8, 6, 4, 9, 11, 7, 1, 5, 10, 3,
		]);
		expect(solveTripOrder(seededMatrix(12, 42), true)).toEqual([
			0, 4, 9, 11, 1, 5, 10, 3, 2, 8, 6, 7,
		]);
		expect(solveTripOrder(seededMatrix(30, 999), false)).toEqual([
			0, 11, 4, 15, 12, 29, 2, 22, 5, 10, 24, 28, 16, 14, 8, 13, 18, 27, 3, 26, 25, 9, 20, 1, 23,
			19, 21, 17, 7, 6,
		]);
	});
});

describe("solveTripOrder with a fixed end", () => {
	it("should visit the fixed end last and order only the stops in between", () => {
		// sin fin conviene ir primero a 3 (0→3→1→2); con 3 fijo al final,
		// 2 antes que 1 evita el tramo carísimo 2→3
		const d = [
			[0, 50, 50, 1],
			[50, 0, 10, 5],
			[50, 10, 0, 100],
			[1, 30, 40, 0],
		];

		expect(solveTripOrder(d, false)).toEqual([0, 3, 1, 2]);
		expect(solveTripOrder(d, false, true)).toEqual([0, 2, 1, 3]);
		// con fin no hay vuelta al origen: roundtrip no cambia el resultado
		expect(solveTripOrder(d, true, true)).toEqual([0, 2, 1, 3]);
	});

	it("should find the exact optimum with the endpoints pinned below 10 stops", () => {
		const d = seededMatrix(8, 7);

		const seq = solveTripOrder(d, false, true);

		expect(seq[0]).toBe(0);
		expect(seq[seq.length - 1]).toBe(7);
		expect(tourCost(seq, d, false)).toBe(optimalCost(d, false, true));
	});

	it("should keep the endpoints pinned and stay within 5% of the optimum on heuristic-sized trips", () => {
		// sin fin, el orden de esta matriz termina en la parada 1
		const d = seededMatrix(10, 42);

		const seq = solveTripOrder(d, false, true);

		expect(seq[0]).toBe(0);
		expect(seq[seq.length - 1]).toBe(9);
		expect([...seq].sort((a, b) => a - b)).toEqual(Array.from({ length: 10 }, (_, i) => i));
		expect(tourCost(seq, d, false)).toBeLessThanOrEqual(optimalCost(d, false, true) * 1.05);
	});

	it("should solve the 30-stop maximum fast with the end pinned", () => {
		const d = seededMatrix(30, 999);

		const startedAt = performance.now();
		const seq = solveTripOrder(d, false, true);
		const elapsed = performance.now() - startedAt;

		expect(seq[0]).toBe(0);
		expect(seq[seq.length - 1]).toBe(29);
		expect([...seq].sort((a, b) => a - b)).toEqual(Array.from({ length: 30 }, (_, i) => i));
		const naive = Array.from({ length: 30 }, (_, i) => i);
		expect(tourCost(seq, d, false)).toBeLessThan(tourCost(naive, d, false));
		expect(elapsed).toBeLessThan(250);
	});
});
