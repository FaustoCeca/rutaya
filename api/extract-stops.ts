import Anthropic, { APIConnectionError, APIError } from "@anthropic-ai/sdk";
import type { VercelRequest, VercelResponse } from "@vercel/node";

// Función serverless de Vercel, autocontenida a propósito: los imports
// relativos sin extensión rompen en el runtime ESM de Node en Vercel
// (ERR_MODULE_NOT_FOUND), así que toda la lógica vive en este archivo.
// En dev, el middleware de Vite (vite.config.ts) importa runExtraction de acá.

const MAX_TEXT_CHARS = 30_000;
// 2 MB de archivo → ~2,8M chars en base64 (el límite de body de Vercel es 4,5 MB)
const MAX_PDF_CHARS = 3_000_000;
const MAX_STOPS = 50;
// también viaja en cada línea del registro
const MODEL = "claude-sonnet-5-5";

// cada causa de falla tiene su respuesta: `error` es el texto que la app
// muestra tal cual y `code` permite distinguir la causa sin leer el mensaje
const FAILURES = {
	not_configured: { status: 503, error: "El servicio de importación no está configurado" },
	rate_limited: { status: 429, error: "Demasiadas importaciones seguidas. Esperá un minuto." },
	invalid_input: { status: 400, error: "El archivo no se pudo leer" },
	budget_exhausted: {
		status: 503,
		error: "La importación no está disponible en este momento. Podés cargar las paradas a mano.",
	},
	provider_busy: {
		status: 503,
		error: "El servicio de importación está saturado. Probá de nuevo en unos minutos.",
	},
	provider_config: { status: 503, error: "El servicio de importación no está configurado" },
	provider_unreachable: {
		status: 502,
		error: "No se pudo conectar con el servicio de importación. Probá de nuevo.",
	},
	refused: { status: 502, error: "No pudimos procesar este archivo." },
	truncated: {
		status: 502,
		error:
			"El archivo tiene demasiadas direcciones para procesarlo de una vez. Dividilo y probá de nuevo.",
	},
	no_result: { status: 502, error: "No se pudieron detectar las direcciones" },
	bad_output: { status: 502, error: "No se pudieron detectar las direcciones. Probá de nuevo." },
	unknown: { status: 502, error: "No se pudieron detectar las direcciones. Probá de nuevo." },
} as const satisfies Record<string, { status: number; error: string }>;

type FailureCode = keyof typeof FAILURES;

// así arranca el mensaje del 400 que devuelve la API al alcanzar el tope de gasto.
// Los problemas de facturación (402, billing_error, saldo de créditos) se
// tratan igual: en ambos casos la importación no vuelve sola en minutos
const BUDGET_MESSAGES = [
	"You have reached your specified API usage limits",
	"You have reached your specified workspace API usage limits",
	"You have reached your API usage limits",
];

// límite laxo por instancia: amortigua abuso del endpoint público sin
// necesitar infraestructura extra (las instancias serverless no comparten memoria)
const RATE_WINDOW_MS = 60_000;
const RATE_MAX_HITS = 20;
let hits: number[] = [];

function rateLimited(): boolean {
	const now = Date.now();
	hits = hits.filter((t) => now - t < RATE_WINDOW_MS);
	if (hits.length >= RATE_MAX_HITS) return true;
	hits.push(now);
	return false;
}

const SYSTEM = `Sos un asistente que extrae direcciones de entrega de documentos de Argentina.
Recibís el contenido de una planilla de cálculo (texto CSV) o un documento PDF (lista de pedidos, remito, hoja de ruta) sin estructura fija: los datos pueden estar en cualquier orden, con o sin encabezados, y mezclados con otra información (nombres, teléfonos, montos, notas).

Tu tarea: detectar cada dirección de entrega y devolver la lista en el mismo orden en que aparece.

Reglas:
- "address" es calle y altura (ej: "San Martín 1400"). Si la calle y el número están en celdas separadas, unilos.
- "locality" es la ciudad o localidad (ej: "Rosario"). Si una fila no la indica pero la planilla sí (en un título, encabezado u otra columna), usá esa. Si no aparece en ningún lado, dejala vacía ("").
- Expandí abreviaturas obvias (av. → Avenida, gral. → General) pero NO inventes datos que no estén en la planilla.
- Ignorá filas que no sean direcciones (totales, encabezados, notas, nombres sueltos).
- No repitas direcciones duplicadas.`;

const SCHEMA = {
	type: "object",
	properties: {
		stops: {
			type: "array",
			items: {
				type: "object",
				properties: {
					address: { type: "string", description: "Calle y altura, ej: 'San Martín 1400'" },
					locality: { type: "string", description: "Ciudad o localidad; '' si no aparece" },
				},
				required: ["address", "locality"],
				additionalProperties: false,
			},
		},
	},
	required: ["stops"],
	additionalProperties: false,
};

interface ExtractionResult {
	status: number;
	body: Record<string, unknown>;
}

type InputKind = "pdf" | "text" | "none";

interface Input {
	kind: InputKind;
	inputChars: number;
	// null cuando lo recibido no sirve para mandarlo al modelo
	content: Anthropic.MessageParam["content"] | null;
}

// misma prioridad de siempre: PDF válido y, si no, texto válido. Si nada sirve,
// kind e inputChars igual describen lo que llegó, para el registro
function readInput(reqBody: unknown): Input {
	const { text, pdf } = (reqBody ?? {}) as { text?: unknown; pdf?: unknown };
	if (typeof pdf === "string" && pdf.length > 0 && pdf.length <= MAX_PDF_CHARS) {
		return {
			kind: "pdf",
			inputChars: pdf.length,
			content: [
				{
					type: "document",
					source: { type: "base64", media_type: "application/pdf", data: pdf },
				},
				{ type: "text", text: "Extraé las direcciones de entrega de este documento." },
			],
		};
	}
	if (typeof text === "string" && text.trim() && text.length <= MAX_TEXT_CHARS) {
		return { kind: "text", inputChars: text.length, content: text };
	}
	if (typeof pdf === "string" && pdf.length > 0) {
		return { kind: "pdf", inputChars: pdf.length, content: null };
	}
	if (typeof text === "string" && text.length > 0) {
		return { kind: "text", inputChars: text.length, content: null };
	}
	return { kind: "none", inputChars: 0, content: null };
}

interface ExtractedStop {
	address: string;
	locality: string;
}

function isStop(value: unknown): value is ExtractedStop {
	if (typeof value !== "object" || value === null) return false;
	const { address, locality } = value as { address?: unknown; locality?: unknown };
	return typeof address === "string" && typeof locality === "string";
}

// valida la forma pedida en SCHEMA; null si el modelo devolvió otra cosa
function parseStops(raw: string): ExtractedStop[] | null {
	let parsed: unknown;
	try {
		parsed = JSON.parse(raw);
	} catch {
		return null;
	}
	if (typeof parsed !== "object" || parsed === null || !("stops" in parsed)) return null;
	const { stops } = parsed;
	if (!Array.isArray(stops) || !stops.every(isStop)) return null;
	return stops
		.map((s) => ({ address: s.address.trim(), locality: s.locality.trim() }))
		.filter((s) => s.address.length > 0)
		.slice(0, MAX_STOPS);
}

// datos del proveedor que se registran cuando están disponibles
interface ProviderDetails {
	// el modelo que respondió; con fallbacks puede no ser el pedido
	model?: string;
	// solo cuando difiere de model
	requestedModel?: string;
	inputTokens?: number;
	outputTokens?: number;
	providerStatus?: number;
	providerErrorType?: string;
	requestId?: string;
}

// el SDK guarda el cuerpo de la respuesta: { type: "error", error: { type, message } }
function providerMessage(err: APIError): string {
	const body = err.error as { error?: { message?: unknown } } | undefined;
	const message = body?.error?.message;
	return typeof message === "string" ? message : err.message.replace(/^\d{3} /, "");
}

function isBudgetError(err: APIError): boolean {
	const message = providerMessage(err);
	if (err.status === 400 && BUDGET_MESSAGES.some((m) => message.startsWith(m))) return true;
	// "credit balance" sale de la redacción habitual del aviso de saldo, no de la
	// documentación: es un criterio adicional, no reemplaza a los otros
	return (
		err.status === 402 ||
		err.type === "billing_error" ||
		message.toLowerCase().includes("credit balance")
	);
}

function classifyError(err: unknown): { code: FailureCode; details: ProviderDetails } {
	// incluye el timeout (APIConnectionTimeoutError hereda de APIConnectionError)
	if (err instanceof APIConnectionError) return { code: "provider_unreachable", details: {} };
	if (!(err instanceof APIError)) return { code: "unknown", details: {} };
	const details: ProviderDetails = {
		providerStatus: err.status,
		providerErrorType: err.type ?? undefined,
		requestId: err.requestID ?? undefined,
	};
	if (isBudgetError(err)) return { code: "budget_exhausted", details };
	const status = err.status;
	if (status === 429 || status === 529) return { code: "provider_busy", details };
	if (status === 401 || status === 403 || status === 404) {
		return { code: "provider_config", details };
	}
	return { code: "unknown", details };
}

interface LogEntry extends ProviderDetails {
	event: "extract-stops";
	outcome: "ok" | FailureCode;
	status: number;
	kind: InputKind;
	inputChars: number;
	model: string;
	durationMs: number;
	stops?: number;
}

// una sola línea JSON por llamada. Nunca lleva el contenido del archivo, las
// direcciones extraídas ni la clave: solo metadatos y consumo de tokens
function writeLog(entry: LogEntry): void {
	const line = JSON.stringify(entry);
	if (entry.outcome === "ok") console.log(line);
	else console.error(line);
}

export async function runExtraction(reqBody: unknown): Promise<ExtractionResult> {
	const startedAt = Date.now();
	const input = readInput(reqBody);
	const logEntry = (
		outcome: LogEntry["outcome"],
		status: number,
		extra: Partial<LogEntry>,
	): LogEntry => ({
		event: "extract-stops",
		outcome,
		status,
		kind: input.kind,
		inputChars: input.inputChars,
		model: MODEL,
		durationMs: Date.now() - startedAt,
		...extra,
	});
	const fail = (code: FailureCode, details: ProviderDetails = {}): ExtractionResult => {
		const { status, error } = FAILURES[code];
		writeLog(logEntry(code, status, details));
		return { status, body: { error, code } };
	};

	const apiKey = process.env.ANTHROPIC_API_KEY;
	if (!apiKey) return fail("not_configured");
	if (rateLimited()) return fail("rate_limited");
	const { content } = input;
	if (content === null) return fail("invalid_input");

	try {
		const client = new Anthropic({ apiKey });
		// Sonnet 5.5 cuesta 60% menos que Opus 5 (docs/decisions/0006). Su calidad
		// sobre planillas desordenadas y PDF escaneados todavía no está medida.
		// effort "medium" contiene la latencia (el thinking adaptativo
		// viene activo por defecto) y fallbacks reintenta en otro modelo algunos
		// rechazos de los clasificadores de seguridad; el resto termina en 502.
		const response = await client.beta.messages.create({
			model: MODEL,
			max_tokens: 16000,
			betas: ["server-side-fallback-2026-07-01"],
			fallbacks: "default",
			system: SYSTEM,
			output_config: { format: { type: "json_schema", schema: SCHEMA }, effort: "medium" },
			messages: [{ role: "user", content }],
		});
		const usage: ProviderDetails = {
			model: response.model,
			requestedModel: response.model === MODEL ? undefined : MODEL,
			inputTokens: response.usage.input_tokens,
			outputTokens: response.usage.output_tokens,
			requestId: response._request_id ?? undefined,
		};
		if (response.stop_reason === "refusal") return fail("refused", usage);
		if (response.stop_reason === "max_tokens") return fail("truncated", usage);
		const block = response.content.find((b) => b.type === "text");
		if (response.stop_reason !== "end_turn" || !block) return fail("no_result", usage);
		const stops = parseStops(block.text);
		if (!stops) return fail("bad_output", usage);
		writeLog(logEntry("ok", 200, { ...usage, stops: stops.length }));
		return { status: 200, body: { stops } };
	} catch (err) {
		const { code, details } = classifyError(err);
		return fail(code, details);
	}
}

// el modelo piensa antes de responder: le damos margen sobre el default de Vercel
export const config = { maxDuration: 60 };

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
	if (req.method !== "POST") {
		res.status(405).end();
		return;
	}
	try {
		// Vercel parsea el JSON a req.body; si llegara como string, lo cubrimos.
		// Un string que no es JSON sigue el camino de cualquier entrada inválida
		let body: unknown = req.body;
		if (typeof body === "string") {
			try {
				body = JSON.parse(body);
			} catch {
				body = null;
			}
		}
		const result = await runExtraction(body ?? null);
		res.status(result.status).json(result.body);
	} catch {
		res.status(502).json({ error: "No se pudieron detectar las direcciones. Probá de nuevo." });
	}
}
