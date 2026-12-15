import handler$30 from "../api/frota-upload-v2";
import handler$29 from "../api/protocolos-parse";
import handler$28 from "../api/mechanic-face";
import handler$27 from "../api/payroll-admin";
import handler$26 from "../api/payroll-archive";
import handler$25 from "../api/payroll-face";
import handler$24 from "../api/payroll-physical-signature";
import handler$22 from "../api/payroll-public-v2";
import handler$21 from "../api/pre-cadastro-candidato";
import handler$20 from "../api/pre-cadastro-convite";
import handler$19 from "../api/pre-cadastro-publico";
import handler$18 from "../api/accounting-portal-admin-view";
import handler$17 from "../api/accounting-vacation-documents";
import handler$16 from "../api/accounting-email-process";
import handler$15 from "../api/accounting-access";
import handler$14 from "../api/accounting-closing-flow";
import handler$13 from "../api/accounting-portal-upload";
import handler$12 from "../api/accounting-review-email-flow";
import handler$11 from "../api/accounting-email-sync";
import handler$10 from "../api/accounting-email-admin";
import handler$9 from "../api/accounting-central-admin";
import handler$8 from "../api/accounting-email-resend";
import handler$7 from "../api/accounting-review-action";
import handler$6 from "../api/pre-cadastro-contabilidade";
import handler$5 from "../api/send-email-pdf";
import handler$4 from "../api/user-email-settings";
import handler$3 from "../api/cleanup-email-attachments";
import handler$2 from "../api/portal-access";
import handler$1 from "../api/filial-portal";
import operatorCode from "../api/operator-code";

/**
* Cloudflare Pages (advanced mode) — _worker.js
*
* - Serve os arquivos estáticos do SPA via env.ASSETS.
* - Executa no Worker apenas rotas /api/* portadas e seguras (autenticação do usuário
*   via JWT do Supabase, RLS preservada, sem service role).
* - Toda outra rota /api/* responde JSON 501 (fail-closed), em vez de cair no index.html.
*
* Handlers estilo Vercel (req, res) são executados por um adaptador mínimo.
*/
const ROUTES = {
	"/api/frota-upload": handler$30,
	"/api/frota-upload-v2": handler$30,
	"/api/protocolos-parse": handler$29,
	"/api/mechanic-face": handler$28,
	"/api/payroll-admin": handler$27,
	"/api/payroll-archive": handler$26,
	"/api/payroll-face": handler$25,
	"/api/payroll-physical-signature": handler$24,
	"/api/payroll-public": handler$22,
	"/api/payroll-public-v2": handler$22,
	"/api/pre-cadastro-candidato": handler$21,
	"/api/pre-cadastro-convite": handler$20,
	"/api/pre-cadastro-publico": handler$19,
	"/api/accounting-portal-admin-view": handler$18,
	"/api/accounting-vacation-documents": handler$17,
	"/api/accounting-email-process": handler$16,
	"/api/accounting-access": handler$15,
	"/api/accounting-closing-flow": handler$14,
	"/api/accounting-portal-upload": handler$13,
	"/api/accounting-review-email-flow": handler$12,
	"/api/accounting-email-sync": handler$11,
	"/api/accounting-email-admin": handler$10,
	"/api/accounting-central-admin": handler$9,
	"/api/accounting-email-resend": handler$8,
	"/api/accounting-review-action": handler$7,
	"/api/pre-cadastro-contabilidade": handler$6,
	"/api/send-email-pdf": handler$5,
	"/api/user-email-settings": handler$4,
	"/api/cleanup-email-attachments": handler$3,
	"/api/portal-access": handler$2,
	"/api/filial-portal": handler$1,
	"/api/operator-code": operatorCode
};
const json = (status, body) => new Response(JSON.stringify(body), {
	status,
	headers: {
		"content-type": "application/json; charset=utf-8",
		"cache-control": "no-store"
	}
});
const MAX_BODY_BYTES = 44e5;
async function runHandler(handler, request, env) {
	const g = globalThis;
	g.process = g.process || { env: {} };
	g.process.env = g.process.env || {};
	for (const [k, v] of Object.entries(env)) if (typeof v === "string") g.process.env[k] = v;
	const headers = {};
	request.headers.forEach((value, key) => {
		headers[key.toLowerCase()] = value;
	});
	if (Number(headers["content-length"] || 0) > MAX_BODY_BYTES) return json(413, {
		ok: false,
		error: "PDF acima do limite da Function."
	});
	const bodyBytes = request.method === "GET" || request.method === "HEAD" ? new Uint8Array(0) : new Uint8Array(await request.arrayBuffer());
	if (bodyBytes.length > MAX_BODY_BYTES) return json(413, {
		ok: false,
		error: "PDF acima do limite da Function."
	});
	const url = new URL(request.url);
	if (!headers["x-forwarded-for"] && headers["cf-connecting-ip"]) headers["x-forwarded-for"] = headers["cf-connecting-ip"];
	if (!headers["x-forwarded-host"]) headers["x-forwarded-host"] = url.host;
	if (!headers["x-forwarded-proto"]) headers["x-forwarded-proto"] = url.protocol.replace(":", "");
	let parsedBody = void 0;
	if (bodyBytes.length && /application\/json/i.test(headers["content-type"] || "")) try {
		parsedBody = JSON.parse(new TextDecoder().decode(bodyBytes));
	} catch {
		parsedBody = void 0;
	}
	const query = {};
	for (const key of new Set(url.searchParams.keys())) {
		const values = url.searchParams.getAll(key);
		query[key] = values.length > 1 ? values : values[0];
	}
	const req = {
		query,
		socket: { remoteAddress: headers["cf-connecting-ip"] || "" },
		method: request.method,
		headers,
		url: request.url,
		body: parsedBody,
		async *[Symbol.asyncIterator]() {
			if (bodyBytes.length) yield bodyBytes;
		}
	};
	return await new Promise((resolve) => {
		let status = 200;
		const outHeaders = new Headers();
		let done = false;
		const finish = (payload) => {
			if (done) return;
			done = true;
			resolve(new Response(payload, {
				status,
				headers: outHeaders
			}));
		};
		const res = {
			setHeader(name, value) {
				outHeaders.set(name, String(value));
				return res;
			},
			status(code) {
				status = code;
				return res;
			},
			json(body) {
				if (!outHeaders.has("content-type")) outHeaders.set("content-type", "application/json; charset=utf-8");
				finish(JSON.stringify(body));
				return res;
			},
			send(body) {
				finish(typeof body === "string" ? body : JSON.stringify(body));
				return res;
			},
			end(body) {
				finish(body ?? null);
				return res;
			}
		};
		Promise.resolve(handler(req, res)).then((result) => {
			if (!done && result instanceof Response) {
				done = true;
				resolve(result);
				return;
			}
			if (!done) finish(null);
		}).catch((error) => {
			console.error("[pages-worker] erro no handler:", error?.message || error);
			status = 500;
			outHeaders.set("content-type", "application/json; charset=utf-8");
			finish(JSON.stringify({
				ok: false,
				error: "Erro interno na função."
			}));
		});
	});
}
export default { async fetch(request, env) {
	const { pathname } = new URL(request.url);
	if (!pathname.startsWith("/api/")) return env.ASSETS.fetch(request);
	const configured = [env.SUPABASE_URL, env.VITE_SUPABASE_URL].filter(Boolean);
	if (configured.some(url => url.replace(/\/$/, "") !== "https://zlzydfdcirdbfbyaiyzk.supabase.co")) {
		return json(503, { ok: false, error: "topac_project_mismatch" });
	}
	const handler = Object.prototype.hasOwnProperty.call(ROUTES, pathname.replace(/\/+$/, "")) ? ROUTES[pathname.replace(/\/+$/, "")] : undefined;
	if (!handler) return json(501, {
		ok: false,
		error: "api_indisponivel_no_preview",
		message: "Esta rota /api ainda não foi portada para o Cloudflare. Use o ambiente Vercel ou aguarde a migração.",
		route: pathname
	});
	return runHandler(handler, request, env);
} };
