import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"
import { dirname, join } from "node:path"
import { readFileSync, writeFileSync, existsSync } from "node:fs"

const __dirname = dirname(fileURLToPath(import.meta.url))
const PS_SCRIPT = join(__dirname, "proton-rotator.ps1")
const STATE_FILE = join(__dirname, "vpn-state.json")

export const FAST_REGIONS = [
  { code: "Fastest", name: "Fastest Server", ping: 15 },
  { code: "NL", name: "Netherlands", ping: 25 },
  { code: "US", name: "United States", ping: 35 },
  { code: "JP", name: "Japan", ping: 45 },
  { code: "BR", name: "Brazil", ping: 20 },
  { code: "RO", name: "Romania", ping: 30 },
  { code: "PL", name: "Poland", ping: 30 },
  { code: "DE", name: "Germany", ping: 25 }
]

export interface RegionState {
  code: string
  name: string
  exhaustedUntil: number | null
  lastUsed: number | null
  failCount: number
}

export interface RotatorConfig {
  enabled: boolean
  currentRegionIndex: number
  cooldownMs: number
  regions: RegionState[]
}

function loadState(): RotatorConfig {
  try {
    if (existsSync(STATE_FILE)) return JSON.parse(readFileSync(STATE_FILE, "utf-8"))
  } catch {}
  const initial: RotatorConfig = {
    enabled: true,
    currentRegionIndex: 0,
    cooldownMs: 30 * 60 * 1000,
    regions: FAST_REGIONS.map((r) => ({ code: r.code, name: r.name, exhaustedUntil: null, lastUsed: null, failCount: 0 }))
  }
  saveState(initial)
  return initial
}

function saveState(state: RotatorConfig): void {
  try { writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), "utf-8") } catch {}
}

function runPowerShell(args: string[]): Promise<any> {
  return new Promise((resolve, reject) => {
    const ps = spawn("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", PS_SCRIPT, ...args])
    let stdout = "", stderr = ""
    ps.stdout.on("data", (d) => { stdout += d.toString() })
    ps.stderr.on("data", (d) => { stderr += d.toString() })
    ps.on("close", (code) => {
      if (code !== 0 && !stdout.trim()) return reject(new Error(`PowerShell failed (${code}): ${stderr}`))
      try { resolve(JSON.parse(stdout.trim())) } catch { resolve({ raw: stdout.trim(), error: stderr.trim() }) }
    })
  })
}

export class ProtonVpnRotator {
  private config: RotatorConfig
  private rotating = false
  constructor() { this.config = loadState() }
  public isEnabled() { return this.config.enabled }
  public setEnabled(val: boolean) { this.config.enabled = val; saveState(this.config) }
  public async getStatus() { return await runPowerShell(["-Action", "status"]) }

  public getNextRegion(): RegionState {
    const now = Date.now(), count = this.config.regions.length
    for (const r of this.config.regions) {
      if (r.exhaustedUntil && r.exhaustedUntil <= now) { r.exhaustedUntil = null; r.failCount = 0 }
    }
    for (let i = 1; i <= count; i++) {
      const idx = (this.config.currentRegionIndex + i) % count
      if (!this.config.regions[idx].exhaustedUntil) {
        this.config.currentRegionIndex = idx
        saveState(this.config)
        return this.config.regions[idx]
      }
    }
    return this.config.regions.reduce((a, b) => ((b.exhaustedUntil ?? 0) < (a.exhaustedUntil ?? 0) ? b : a))
  }

  public async handleQuotaExhausted() {
    if (this.rotating) return { rotated: false, error: "Rotation in flight" }
    this.rotating = true
    try {
      const current = this.config.regions[this.config.currentRegionIndex]
      current.exhaustedUntil = Date.now() + this.config.cooldownMs
      current.lastUsed = Date.now()
      const next = this.getNextRegion()
      const result = await runPowerShell(["-Action", "connect", "-Region", next.code])
      next.lastUsed = Date.now()
      saveState(this.config)
      return { rotated: result.success === true, region: next.name, ip: result.ip }
    } catch (err: any) {
      return { rotated: false, error: err.message }
    } finally {
      this.rotating = false
    }
  }

  public async rotateTo(regionCode = "fastest") { return await runPowerShell(["-Action", "connect", "-Region", regionCode]) }
  public async disconnect() { return await runPowerShell(["-Action", "disconnect"]) }
}

export const rotator = new ProtonVpnRotator()
