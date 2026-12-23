import { dart, errorText } from "../connect/dart";
export const dynamic = "force-dynamic";
export async function GET() {
  const [rows, zipBytes] = await Promise.all([
    dart("accounts", "00126380", "2025", "CFS")
      .then(async (r) => ((await r.json()) as { rows: string[][] }).rows.length)
      .catch(errorText),
    dart("index", "", "", "")
      .then(async (r) => (await r.arrayBuffer()).byteLength)
      .catch(errorText),
  ]);
  return Response.json(
    { rows, zipBytes },
    {
      headers: { "Cache-Control": "private, no-store" },
      status:
        typeof rows === "number" && typeof zipBytes === "number" ? 200 : 502,
    },
  );
}
