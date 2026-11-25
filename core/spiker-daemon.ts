import http from "node:http"
import { rotator } from "./spiker-rotator.ts"

const PORT = 54321

const server = http.createServer(async (req, res) => {
  res.setHeader("Content-Type", "application/json")
  res.setHeader("Access-Control-Allow-Origin", "*")
  const url = new URL(req.url || "/", `http://${req.headers.host}`)
  try {
    if (url.pathname === "/status") return res.end(JSON.stringify({ ok: true, status: await rotator.getStatus() }))
    if (url.pathname === "/rotate") return res.end(JSON.stringify({ ok: true, outcome: await rotator.handleQuotaExhausted() }))
    if (url.pathname === "/connect") return res.end(JSON.stringify({ ok: true, outcome: await rotator.rotateTo(url.searchParams.get("region") || "fastest") }))
    if (url.pathname === "/disconnect") return res.end(JSON.stringify({ ok: true, outcome: await rotator.disconnect() }))
    res.statusCode = 404
    return res.end(JSON.stringify({ error: "Not found" }))
  } catch (err: any) {
    res.statusCode = 500
    return res.end(JSON.stringify({ error: err.message }))
  }
})

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[SpikerDaemon] ProtonVPN Rotator daemon listening on http://127.0.0.1:${PORT}`)
})
