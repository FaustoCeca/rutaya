// @vitest-environment node
import { APIConnectionError, APIConnectionTimeoutError, APIError } from "@anthropic-ai/sdk";
import type { VercelRequest, VercelResponse } from "@vercel/node";
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from "vitest";
import handler, { runExtraction } from "../../../api/extract-stops";

// El SDK queda mockeado: ningún test sale a la red. Se conservan las clases de
// error reales para que la función las reconozca igual que en producción.
const create = vi.hoisted(() => vi.fn());

vi.mock("@anthropic-ai/sdk", async (importOriginal) => {
	const actual = await importOriginal<typeof import("@anthropic-ai/sdk")>();
	class FakeAnthropic {
		beta = { messages: { create } };
	}
	return { ...actual, default: FakeAnthropic };
});

const API_KEY = "sk-ant-api03-clave-de-prueba";
const MODEL = "claude-sonnet-5-5";
const TEXT_INPUT =
	"Cliente;Dirección;Ciudad\nAna;Calle Falsa 123;Rosario\nLuis;Av. Pellegrini 900;Rosario";
const PDF_INPUT = "JVBERi0xLjQKJcOkw7zDtsOfCjIgMCBvYmoKPDwvTGVuZ3RoIDMgMCBSL0ZpbHRlci9GbGF0ZQ==";
const REQUEST_ID = "req_011CZprueba";

// nada de esto puede aparecer en el registro: contenido, direcciones ni clave
const FORBIDDEN_IN_LOG = [API_KEY, TEXT_INPUT, PDF_INPUT, "Calle Falsa", "Pellegrini", "Rosario"];

const NOT_CONFIGURED = "El servicio de importación no está configurado";
const RETRY = "No se pudieron detectar las direcciones. Probá de nuevo.";

function stopsJson(stops: { address: string; locality: string }[]): string {
	return JSON.stringify({ stops });
}

function providerMessage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
	return {
		id: "msg_01",
		type: "message",
		role: "assistant",
		model: MODEL,
		content: [
			{
				type: "text",
				text: stopsJson([
					{ address: "Calle Falsa 123", locality: "Rosario" },
					{ address: "Avenida Pellegrini 900", locality: "Rosario" },
				]),
			},
		],
		stop_reason: "end_turn",
		stop_sequence: null,
		usage: { input_tokens: 1834, output_tokens: 211 },
		_request_id: REQUEST_ID,
		...overrides,
	};
}

// arma el error tal como lo genera el SDK a partir de la respuesta HTTP
function providerError(status: number, type: string, message: string): APIError {
	return APIError.generate(
		status,
		{ type: "error", error: { type, message }, request_id: REQUEST_ID },
		undefined,
		new Headers({ "request-id": REQUEST_ID }),
	);
}

let clock = Date.UTC(2026, 0, 1);
let logSpy: MockInstance<typeof console.log>;
let errorSpy: MockInstance<typeof console.error>;

beforeEach(() => {
	// cada test arranca en una ventana nueva del límite en memoria
	clock += 120_000;
	vi.useFakeTimers({ toFake: ["Date", "performance"] });
	vi.setSystemTime(clock);
	vi.stubEnv("ANTHROPIC_API_KEY", API_KEY);
	create.mockReset();
	logSpy = vi.spyOn(console, "log").mockImplementation(() => {});
	errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

// devuelve la única línea registrada, verificando nivel, formato y que no filtre contenido
function onlyLogLine(level: "log" | "error"): Record<string, unknown> {
	const used = level === "log" ? logSpy : errorSpy;
	const other = level === "log" ? errorSpy : logSpy;
	expect(other).not.toHaveBeenCalled();
	expect(used).toHaveBeenCalledTimes(1);
	const args = used.mock.calls[0];
	expect(args).toHaveLength(1);
	const line = args[0];
	expect(typeof line).toBe("string");
	const raw = line as string;
	expect(raw).not.toContain("\n");
	for (const forbidden of FORBIDDEN_IN_LOG) {
		expect(raw).not.toContain(forbidden);
	}
	const entry: unknown = JSON.parse(raw);
	expect(entry).toBeTypeOf("object");
	return entry as Record<string, unknown>;
}

function textLog(fields: Record<string, unknown>): Record<string, unknown> {
	return {
		event: "extract-stops",
		kind: "text",
		inputChars: TEXT_INPUT.length,
		model: MODEL,
		durationMs: expect.any(Number),
		...fields,
	};
}

describe("runExtraction", () => {
	describe("when the import cannot start", () => {
		it("should answer not_configured without calling the provider when there is no API key", async () => {
			vi.stubEnv("ANTHROPIC_API_KEY", "");

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 503,
				body: { error: NOT_CONFIGURED, code: "not_configured" },
			});
			expect(create).not.toHaveBeenCalled();
			expect(onlyLogLine("error")).toEqual(textLog({ outcome: "not_configured", status: 503 }));
		});

		it("should answer rate_limited once the in-memory limit is exhausted", async () => {
			create.mockResolvedValue(providerMessage());
			for (let i = 0; i < 20; i++) {
				expect((await runExtraction({ text: TEXT_INPUT })).status).toBe(200);
			}
			logSpy.mockClear();
			errorSpy.mockClear();

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 429,
				body: {
					error: "Demasiadas importaciones seguidas. Esperá un minuto.",
					code: "rate_limited",
				},
			});
			expect(create).toHaveBeenCalledTimes(20);
			expect(onlyLogLine("error")).toEqual(textLog({ outcome: "rate_limited", status: 429 }));
		});

		it.each([
			["an empty body", null, "none", 0],
			["a blank text", { text: "   " }, "text", 3],
			["an oversized text", { text: "x".repeat(30_001) }, "text", 30_001],
			["an oversized PDF", { pdf: "y".repeat(3_000_001) }, "pdf", 3_000_001],
		])("should answer invalid_input for %s", async (_name, reqBody, kind, inputChars) => {
			const result = await runExtraction(reqBody);

			expect(result).toEqual({
				status: 400,
				body: { error: "El archivo no se pudo leer", code: "invalid_input" },
			});
			expect(create).not.toHaveBeenCalled();
			const entry = onlyLogLine("error");
			expect(entry).toEqual({
				event: "extract-stops",
				outcome: "invalid_input",
				status: 400,
				kind,
				inputChars,
				model: MODEL,
				durationMs: expect.any(Number),
			});
			expect(String(errorSpy.mock.calls[0][0]).length).toBeLessThan(1_000);
		});
	});

	describe("when the provider rejects the request", () => {
		it.each([
			"You have reached your specified API usage limits. You will regain access on 2026-08-01 at 00:00 UTC.",
			"You have reached your specified workspace API usage limits. You will regain access on 2026-08-01 at 00:00 UTC.",
			"You have reached your API usage limits.",
		])("should answer budget_exhausted for the spend limit message %#", async (message) => {
			create.mockRejectedValue(providerError(400, "invalid_request_error", message));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 503,
				body: {
					error:
						"La importación no está disponible en este momento. Podés cargar las paradas a mano.",
					code: "budget_exhausted",
				},
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({
					outcome: "budget_exhausted",
					status: 503,
					providerStatus: 400,
					providerErrorType: "invalid_request_error",
					requestId: REQUEST_ID,
				}),
			);
		});

		// cada caso cumple uno solo de los criterios de facturación
		it.each([
			["a provider 402", 402, "api_error", "Payment required"],
			["a billing_error type", 400, "billing_error", "Billing issue on this organization"],
			[
				"a credit balance message",
				400,
				"invalid_request_error",
				"Your credit balance is too low to access the Anthropic API.",
			],
			[
				"a credit balance message in another case",
				400,
				"invalid_request_error",
				"Your CREDIT Balance is too low to access the Anthropic API.",
			],
		])("should answer budget_exhausted for %s", async (_name, providerStatus, type, message) => {
			create.mockRejectedValue(providerError(providerStatus, type, message));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 503,
				body: {
					error:
						"La importación no está disponible en este momento. Podés cargar las paradas a mano.",
					code: "budget_exhausted",
				},
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({
					outcome: "budget_exhausted",
					status: 503,
					providerStatus,
					providerErrorType: type,
					requestId: REQUEST_ID,
				}),
			);
		});

		it.each([
			[429, "rate_limit_error"],
			[529, "overloaded_error"],
		])("should answer provider_busy for a provider %i", async (providerStatus, type) => {
			create.mockRejectedValue(providerError(providerStatus, type, "Busy"));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 503,
				body: {
					error: "El servicio de importación está saturado. Probá de nuevo en unos minutos.",
					code: "provider_busy",
				},
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({
					outcome: "provider_busy",
					status: 503,
					providerStatus,
					providerErrorType: type,
					requestId: REQUEST_ID,
				}),
			);
		});

		it.each([
			[401, "authentication_error"],
			[403, "permission_error"],
			[404, "not_found_error"],
		])("should answer provider_config for a provider %i", async (providerStatus, type) => {
			create.mockRejectedValue(providerError(providerStatus, type, "Nope"));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 503,
				body: { error: NOT_CONFIGURED, code: "provider_config" },
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({
					outcome: "provider_config",
					status: 503,
					providerStatus,
					providerErrorType: type,
					requestId: REQUEST_ID,
				}),
			);
		});

		it.each([
			["a connection error", () => new APIConnectionError({ message: "Connection error." })],
			["a timeout", () => new APIConnectionTimeoutError()],
		])("should answer provider_unreachable for %s", async (_name, makeError) => {
			create.mockRejectedValue(makeError());

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 502,
				body: {
					error: "No se pudo conectar con el servicio de importación. Probá de nuevo.",
					code: "provider_unreachable",
				},
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({ outcome: "provider_unreachable", status: 502 }),
			);
		});

		it.each([
			["a provider 500", 500, "api_error", "Internal server error"],
			[
				"a provider 400 that is not the spend limit",
				400,
				"invalid_request_error",
				"messages.0.content.0.pdf.source.base64.data: The PDF specified was not valid.",
			],
		])("should answer unknown for %s", async (_name, providerStatus, type, message) => {
			create.mockRejectedValue(providerError(providerStatus, type, message));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({ status: 502, body: { error: RETRY, code: "unknown" } });
			expect(onlyLogLine("error")).toEqual(
				textLog({
					outcome: "unknown",
					status: 502,
					providerStatus,
					providerErrorType: type,
					requestId: REQUEST_ID,
				}),
			);
		});

		it("should answer unknown for an unexpected error", async () => {
			create.mockRejectedValue(new Error("boom"));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({ status: 502, body: { error: RETRY, code: "unknown" } });
			expect(onlyLogLine("error")).toEqual(textLog({ outcome: "unknown", status: 502 }));
		});
	});

	describe("when the provider answers without usable stops", () => {
		const tokens = { inputTokens: 1834, outputTokens: 211, requestId: REQUEST_ID };

		it("should answer refused when the model refuses", async () => {
			create.mockResolvedValue(providerMessage({ stop_reason: "refusal", content: [] }));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 502,
				body: { error: "No pudimos procesar este archivo.", code: "refused" },
			});
			expect(onlyLogLine("error")).toEqual(textLog({ outcome: "refused", status: 502, ...tokens }));
		});

		it("should answer truncated when the output hits max_tokens", async () => {
			create.mockResolvedValue(
				providerMessage({
					stop_reason: "max_tokens",
					content: [{ type: "text", text: '{"stops":[{"address":"Calle Falsa 123","loca' }],
				}),
			);

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 502,
				body: {
					error:
						"El archivo tiene demasiadas direcciones para procesarlo de una vez. Dividilo y probá de nuevo.",
					code: "truncated",
				},
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({ outcome: "truncated", status: 502, ...tokens }),
			);
		});

		it.each([
			["another stop reason", { stop_reason: "pause_turn" }],
			["no text block", { content: [] }],
		])("should answer no_result for %s", async (_name, overrides) => {
			create.mockResolvedValue(providerMessage(overrides));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 502,
				body: { error: "No se pudieron detectar las direcciones", code: "no_result" },
			});
			expect(onlyLogLine("error")).toEqual(
				textLog({ outcome: "no_result", status: 502, ...tokens }),
			);
		});

		it.each([
			["text that is not JSON", "Calle Falsa 123, Rosario"],
			["JSON without stops", '{"paradas":[{"address":"Calle Falsa 123","locality":"Rosario"}]}'],
			["a stop without locality", '{"stops":[{"address":"Calle Falsa 123"}]}'],
			["a stop with a non-string address", '{"stops":[{"address":123,"locality":"Rosario"}]}'],
		])("should answer bad_output for %s", async (_name, text) => {
			create.mockResolvedValue(providerMessage({ content: [{ type: "text", text }] }));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({ status: 502, body: { error: RETRY, code: "bad_output" } });
			expect(onlyLogLine("error")).toEqual(
				textLog({ outcome: "bad_output", status: 502, ...tokens }),
			);
		});
	});

	describe("when the extraction succeeds", () => {
		it("should return trimmed stops without empty addresses and log usage", async () => {
			create.mockImplementation(async () => {
				vi.advanceTimersByTime(1_500);
				return providerMessage({
					content: [
						{
							type: "text",
							text: stopsJson([
								{ address: "  Calle Falsa 123 ", locality: " Rosario " },
								{ address: "   ", locality: "Rosario" },
								{ address: "Avenida Pellegrini 900", locality: "" },
							]),
						},
					],
				});
			});

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({
				status: 200,
				body: {
					stops: [
						{ address: "Calle Falsa 123", locality: "Rosario" },
						{ address: "Avenida Pellegrini 900", locality: "" },
					],
				},
			});
			expect(onlyLogLine("log")).toEqual(
				textLog({
					outcome: "ok",
					status: 200,
					durationMs: 1_500,
					inputTokens: 1834,
					outputTokens: 211,
					stops: 2,
					requestId: REQUEST_ID,
				}),
			);
		});

		it("should cap the stops at 50", async () => {
			const many = Array.from({ length: 60 }, (_, i) => ({
				address: `Calle Falsa ${i + 1}`,
				locality: "Rosario",
			}));
			create.mockResolvedValue(
				providerMessage({ content: [{ type: "text", text: stopsJson(many) }] }),
			);

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result).toEqual({ status: 200, body: { stops: many.slice(0, 50) } });
			expect(onlyLogLine("log")).toMatchObject({ outcome: "ok", status: 200, stops: 50 });
		});

		it("should keep the request parameters for a text input", async () => {
			create.mockResolvedValue(providerMessage());

			await runExtraction({ text: TEXT_INPUT });

			expect(create).toHaveBeenCalledTimes(1);
			expect(create).toHaveBeenCalledWith(
				expect.objectContaining({
					model: MODEL,
					max_tokens: 16000,
					betas: ["server-side-fallback-2026-07-01"],
					fallbacks: "default",
					output_config: expect.objectContaining({ effort: "medium" }),
					messages: [{ role: "user", content: TEXT_INPUT }],
				}),
			);
		});

		it("should send a PDF as a document and log it as pdf", async () => {
			create.mockResolvedValue(providerMessage());

			const result = await runExtraction({ pdf: PDF_INPUT });

			expect(result.status).toBe(200);
			expect(create).toHaveBeenCalledWith(
				expect.objectContaining({
					model: MODEL,
					messages: [
						{
							role: "user",
							content: [
								{
									type: "document",
									source: { type: "base64", media_type: "application/pdf", data: PDF_INPUT },
								},
								{ type: "text", text: "Extraé las direcciones de entrega de este documento." },
							],
						},
					],
				}),
			);
			expect(onlyLogLine("log")).toEqual({
				event: "extract-stops",
				outcome: "ok",
				status: 200,
				kind: "pdf",
				inputChars: PDF_INPUT.length,
				model: MODEL,
				durationMs: expect.any(Number),
				inputTokens: 1834,
				outputTokens: 211,
				stops: 2,
				requestId: REQUEST_ID,
			});
		});
	});

	describe("when a fallback model answers", () => {
		const FALLBACK = "claude-opus-5";

		it.each([
			["a success", {}, "log", "ok", 200, { stops: 2 }],
			["a refusal", { stop_reason: "refusal", content: [] }, "error", "refused", 502, {}],
		] as const)("should log the answering model and the requested one for %s", async (_name, overrides, level, outcome, status, extra) => {
			create.mockResolvedValue(providerMessage({ model: FALLBACK, ...overrides }));

			const result = await runExtraction({ text: TEXT_INPUT });

			expect(result.status).toBe(status);
			expect(onlyLogLine(level)).toEqual(
				textLog({
					outcome,
					status,
					model: FALLBACK,
					requestedModel: MODEL,
					inputTokens: 1834,
					outputTokens: 211,
					requestId: REQUEST_ID,
					...extra,
				}),
			);
		});
	});
});

// request y response mínimos: solo lo que usa el handler
function fakeRequest(method: string, body?: unknown): VercelRequest {
	return { method, body } as unknown as VercelRequest;
}

function fakeResponse() {
	const res = {
		status: vi.fn(() => res),
		json: vi.fn(() => res),
		end: vi.fn(() => res),
	};
	return res;
}

describe("handler", () => {
	it("should treat a string body that is not JSON as invalid input", async () => {
		const res = fakeResponse();

		await handler(
			fakeRequest("POST", '{"text":"Calle Falsa 123;Rosario'),
			res as unknown as VercelResponse,
		);

		expect(res.status).toHaveBeenCalledTimes(1);
		expect(res.status).toHaveBeenCalledWith(400);
		expect(res.json).toHaveBeenCalledTimes(1);
		expect(res.json).toHaveBeenCalledWith({
			error: "El archivo no se pudo leer",
			code: "invalid_input",
		});
		expect(create).not.toHaveBeenCalled();
		expect(onlyLogLine("error")).toEqual({
			event: "extract-stops",
			outcome: "invalid_input",
			status: 400,
			kind: "none",
			inputChars: 0,
			model: MODEL,
			durationMs: expect.any(Number),
		});
	});

	it("should still parse a string body that is valid JSON", async () => {
		create.mockResolvedValue(providerMessage());
		const res = fakeResponse();

		await handler(
			fakeRequest("POST", JSON.stringify({ text: TEXT_INPUT })),
			res as unknown as VercelResponse,
		);

		expect(res.status).toHaveBeenCalledWith(200);
		expect(res.json).toHaveBeenCalledWith({
			stops: [
				{ address: "Calle Falsa 123", locality: "Rosario" },
				{ address: "Avenida Pellegrini 900", locality: "Rosario" },
			],
		});
		expect(onlyLogLine("log")).toMatchObject({ outcome: "ok", status: 200, kind: "text" });
	});

	it("should answer 405 with no body and no log line for a non-POST request", async () => {
		const res = fakeResponse();

		await handler(fakeRequest("GET"), res as unknown as VercelResponse);

		expect(res.status).toHaveBeenCalledTimes(1);
		expect(res.status).toHaveBeenCalledWith(405);
		expect(res.end).toHaveBeenCalledTimes(1);
		expect(res.end).toHaveBeenCalledWith();
		expect(res.json).not.toHaveBeenCalled();
		expect(create).not.toHaveBeenCalled();
		expect(logSpy).not.toHaveBeenCalled();
		expect(errorSpy).not.toHaveBeenCalled();
	});
});
