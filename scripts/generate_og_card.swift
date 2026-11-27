#!/usr/bin/env swift
// ==============================================================================
// MedLedger Hybrid (#BuildHybridAI 2026) — Open Graph Social Preview Card Generator
//
// Renders a publication-grade 1200x630 PNG social preview card using native macOS
// CoreGraphics + AppKit directly to `web/public/og-card.png`.
//
// Usage:
//   swift scripts/generate_og_card.swift
// ==============================================================================

import AppKit
import CoreGraphics
import Foundation

let canvasWidth: Int = 1200
let canvasHeight: Int = 630
let W = CGFloat(canvasWidth)
let H = CGFloat(canvasHeight)

// Resolve repository root relative to this script file (`scripts/generate_og_card.swift`)
let scriptURL = URL(fileURLWithPath: CommandLine.arguments[0]).standardizedFileURL
let repoRootURL = scriptURL.deletingLastPathComponent().deletingLastPathComponent()
let outputURL = repoRootURL.appendingPathComponent("web/public/og-card.png")

// MARK: - Color & Geometry Helpers

func hexColor(_ hex: UInt32, alpha: CGFloat = 1.0) -> NSColor {
    let r = CGFloat((hex >> 16) & 0xFF) / 255.0
    let g = CGFloat((hex >> 8) & 0xFF) / 255.0
    let b = CGFloat(hex & 0xFF) / 255.0
    return NSColor(deviceRed: r, green: g, blue: b, alpha: alpha)
}

/// Converts intuitive top-left coordinates (y=0 at top edge) into native macOS bottom-left CGRect.
func topRect(_ x: CGFloat, _ yFromTop: CGFloat, _ w: CGFloat, _ h: CGFloat) -> CGRect {
    CGRect(x: x, y: H - yFromTop - h, width: w, height: h)
}

func topPoint(_ x: CGFloat, _ yFromTop: CGFloat) -> CGPoint {
    CGPoint(x: x, y: H - yFromTop)
}

func drawRoundedBox(
    rect: CGRect,
    radius: CGFloat,
    fill: NSColor?,
    stroke: NSColor? = nil,
    lineWidth: CGFloat = 1.0
) {
    let path = NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)
    if let fillColor = fill {
        fillColor.setFill()
        path.fill()
    }
    if let strokeColor = stroke {
        strokeColor.setStroke()
        path.lineWidth = lineWidth
        path.stroke()
    }
}

func drawText(
    _ text: String,
    in rect: CGRect,
    font: NSFont,
    color: NSColor,
    alignment: NSTextAlignment = .left,
    kern: CGFloat = 0.0
) {
    let paragraph = NSMutableParagraphStyle()
    paragraph.alignment = alignment
    paragraph.lineBreakMode = .byTruncatingTail
    let attrs: [NSAttributedString.Key: Any] = [
        .font: font,
        .foregroundColor: color,
        .paragraphStyle: paragraph,
        .kern: kern,
    ]
    NSAttributedString(string: text, attributes: attrs).draw(in: rect)
}

func drawShieldIcon(in rect: CGRect, strokeColor: NSColor, fillColor: NSColor, checkColor: NSColor) {
    let cx = rect.midX
    let topY = rect.maxY
    let botY = rect.minY
    let leftX = rect.minX
    let rightX = rect.maxX
    let w = rect.width
    let h = rect.height

    let shield = NSBezierPath()
    shield.move(to: CGPoint(x: cx, y: topY))
    shield.line(to: CGPoint(x: rightX - w * 0.06, y: topY - h * 0.18))
    shield.line(to: CGPoint(x: rightX - w * 0.06, y: botY + h * 0.42))
    shield.curve(
        to: CGPoint(x: cx, y: botY),
        controlPoint1: CGPoint(x: rightX - w * 0.06, y: botY + h * 0.16),
        controlPoint2: CGPoint(x: cx + w * 0.20, y: botY + h * 0.05)
    )
    shield.curve(
        to: CGPoint(x: leftX + w * 0.06, y: botY + h * 0.42),
        controlPoint1: CGPoint(x: cx - w * 0.20, y: botY + h * 0.05),
        controlPoint2: CGPoint(x: leftX + w * 0.06, y: botY + h * 0.16)
    )
    shield.line(to: CGPoint(x: leftX + w * 0.06, y: topY - h * 0.18))
    shield.close()

    fillColor.setFill()
    shield.fill()
    strokeColor.setStroke()
    shield.lineWidth = 1.8
    shield.lineJoinStyle = .round
    shield.stroke()

    // Crisp clinical cross inside shield
    let crossW = w * 0.16
    let crossLen = h * 0.44
    let vBar = NSRect(x: cx - crossW / 2, y: rect.midY - crossLen / 2 + h * 0.02, width: crossW, height: crossLen)
    let hBar = NSRect(x: cx - crossLen / 2, y: rect.midY - crossW / 2 + h * 0.02, width: crossLen, height: crossW)
    checkColor.setFill()
    NSBezierPath(roundedRect: vBar, xRadius: 1.2, yRadius: 1.2).fill()
    NSBezierPath(roundedRect: hBar, xRadius: 1.2, yRadius: 1.2).fill()
}

// MARK: - Create Offscreen 1200x630 Bitmap Context

guard let bitmapRep = NSBitmapImageRep(
    bitmapDataPlanes: nil,
    pixelsWide: canvasWidth,
    pixelsHigh: canvasHeight,
    bitsPerSample: 8,
    samplesPerPixel: 4,
    hasAlpha: true,
    isPlanar: false,
    colorSpaceName: .deviceRGB,
    bytesPerRow: 0,
    bitsPerPixel: 0
), let graphicsCtx = NSGraphicsContext(bitmapImageRep: bitmapRep) else {
    fputs("ERROR: Failed to initialize 1200x630 NSBitmapImageRep graphics context.\n", stderr)
    exit(1)
}

NSGraphicsContext.saveGraphicsState()
NSGraphicsContext.current = graphicsCtx
let cg = graphicsCtx.cgContext
cg.setAllowsAntialiasing(true)
cg.setShouldAntialias(true)
cg.setShouldSmoothFonts(true)

let colorSpace = CGColorSpaceCreateDeviceRGB()

// 1. Deep Clinical Slate Gradient Background (#09101E -> #0F172A -> #121E34)
if let bgGradient = CGGradient(
    colorsSpace: colorSpace,
    colors: [
        hexColor(0x09101E).cgColor,
        hexColor(0x0F172A).cgColor,
        hexColor(0x132038).cgColor,
    ] as CFArray,
    locations: [0.0, 0.55, 1.0]
) {
    cg.drawLinearGradient(
        bgGradient,
        start: topPoint(0, 0),
        end: topPoint(W, H),
        options: []
    )
}

// 2. Subtle Ambient Radial Glows (Emerald Left + Crimson Right)
if let emeraldGlow = CGGradient(
    colorsSpace: colorSpace,
    colors: [hexColor(0x10B981, alpha: 0.16).cgColor, hexColor(0x10B981, alpha: 0.0).cgColor] as CFArray,
    locations: [0.0, 1.0]
) {
    cg.drawRadialGradient(
        emeraldGlow,
        startCenter: topPoint(170, 130),
        startRadius: 10,
        endCenter: topPoint(170, 130),
        endRadius: 340,
        options: []
    )
}

if let crimsonGlow = CGGradient(
    colorsSpace: colorSpace,
    colors: [hexColor(0xEF4444, alpha: 0.14).cgColor, hexColor(0xEF4444, alpha: 0.0).cgColor] as CFArray,
    locations: [0.0, 1.0]
) {
    cg.drawRadialGradient(
        crimsonGlow,
        startCenter: topPoint(960, 210),
        startRadius: 10,
        endCenter: topPoint(960, 210),
        endRadius: 340,
        options: []
    )
}

// 3. Precision Clinical Grid Overlay (40px intervals, ultra-subtle)
cg.saveGState()
cg.setStrokeColor(hexColor(0x94A3B8, alpha: 0.055).cgColor)
cg.setLineWidth(1.0)
for gx in stride(from: 40.0, to: Double(W), by: 40.0) {
    cg.move(to: CGPoint(x: CGFloat(gx) + 0.5, y: 0))
    cg.addLine(to: CGPoint(x: CGFloat(gx) + 0.5, y: H))
}
for gy in stride(from: 40.0, to: Double(H), by: 40.0) {
    cg.move(to: CGPoint(x: 0, y: CGFloat(gy) + 0.5))
    cg.addLine(to: CGPoint(x: W, y: CGFloat(gy) + 0.5))
}
cg.strokePath()
cg.restoreGState()

// Outer Precision Frame
drawRoundedBox(
    rect: topRect(16, 16, W - 32, H - 32),
    radius: 18,
    fill: nil,
    stroke: hexColor(0x334155, alpha: 0.55),
    lineWidth: 1.2
)

// MARK: - Typography Helpers

let sansHeavy60 = NSFont.systemFont(ofSize: 56, weight: .bold)
let sansSemi23 = NSFont.systemFont(ofSize: 22.5, weight: .semibold)
let sansMed17 = NSFont.systemFont(ofSize: 17, weight: .medium)
let sansBold15 = NSFont.systemFont(ofSize: 15, weight: .bold)
let sansSemi13 = NSFont.systemFont(ofSize: 13, weight: .semibold)
let sansReg12 = NSFont.systemFont(ofSize: 12.5, weight: .regular)

let monoBold46 = NSFont.monospacedSystemFont(ofSize: 44, weight: .bold)
let monoBold30 = NSFont.monospacedSystemFont(ofSize: 29, weight: .bold)
let monoSemi19 = NSFont.monospacedSystemFont(ofSize: 18.5, weight: .semibold)
let monoBold13 = NSFont.monospacedSystemFont(ofSize: 13, weight: .bold)
let monoBold12 = NSFont.monospacedSystemFont(ofSize: 12, weight: .bold)
let monoSemi12 = NSFont.monospacedSystemFont(ofSize: 12, weight: .semibold)
let monoBold11 = NSFont.monospacedSystemFont(ofSize: 11, weight: .bold)
let monoMed11 = NSFont.monospacedSystemFont(ofSize: 11, weight: .medium)
let monoBold10 = NSFont.monospacedSystemFont(ofSize: 10.5, weight: .bold)

// MARK: - Left Column: Brand, Badges, Title, KPIs & Firewall Strip

// Badge 1: 0 BYTES PII EGRESS Emerald Shield Badge
let piiBadgeRect = topRect(56, 48, 252, 36)
drawRoundedBox(
    rect: piiBadgeRect,
    radius: 18,
    fill: hexColor(0x064E3B, alpha: 0.72),
    stroke: hexColor(0x10B981, alpha: 0.90),
    lineWidth: 1.4
)
drawShieldIcon(
    in: topRect(69, 55, 20, 22),
    strokeColor: hexColor(0x34D399),
    fillColor: hexColor(0x0F172A),
    checkColor: hexColor(0x10B981)
)
drawText(
    "0 BYTES PII EGRESS",
    in: topRect(97, 58, 202, 20),
    font: monoBold13,
    color: hexColor(0x6EE7B7),
    kern: 0.7
)

// Badge 2: #BuildHybridAI 2026 Tag
let hackBadgeRect = topRect(320, 48, 204, 36)
drawRoundedBox(
    rect: hackBadgeRect,
    radius: 18,
    fill: hexColor(0x1E293B, alpha: 0.85),
    stroke: hexColor(0x38BDF8, alpha: 0.55),
    lineWidth: 1.2
)
drawText(
    "#BuildHybridAI 2026",
    in: topRect(332, 58, 180, 20),
    font: monoBold13,
    color: hexColor(0x7DD3FC),
    alignment: .center,
    kern: 0.4
)

// Hero Title Lockup: "MedLedger Hybrid"
let titleAttr = NSMutableAttributedString(
    string: "MedLedger ",
    attributes: [
        .font: sansHeavy60,
        .foregroundColor: hexColor(0xF8FAFC),
        .kern: -1.2,
    ]
)
titleAttr.append(
    NSAttributedString(
        string: "Hybrid",
        attributes: [
            .font: sansHeavy60,
            .foregroundColor: hexColor(0x10B981),
            .kern: -1.2,
        ]
    )
)
titleAttr.draw(in: topRect(54, 108, 630, 74))

// Subtitles
drawText(
    "Zero-Egress On-Device Medication Reconciliation",
    in: topRect(56, 188, 630, 32),
    font: sansSemi23,
    color: hexColor(0xE2E8F0)
)
drawText(
    "SwiftUI iOS 27.2  ·  Chrome Web Caregiver Portal",
    in: topRect(56, 226, 630, 26),
    font: sansMed17,
    color: hexColor(0x94A3B8)
)

// 3 Empirical KPI Telemetry Cards (y: 282..406)
struct KpiCard {
    let label: String
    let value: String
    let detail: String
    let accentHex: UInt32
}

let kpis: [KpiCard] = [
    KpiCard(label: "PII REDACTION", value: "50 / 50", detail: "100% · 0 B leaked", accentHex: 0x10B981),
    KpiCard(label: "ON-DEVICE SPEED", value: "413 ms", detail: "5.8× vs 2.4s Cloud", accentHex: 0x38BDF8),
    KpiCard(label: "UNIT COST", value: "$0.0004", detail: "vs $206 manual rec", accentHex: 0xA78BFA),
]

for (idx, kpi) in kpis.enumerated() {
    let cardX = 56.0 + CGFloat(idx) * 214.0
    let cardRect = topRect(cardX, 282, 200, 124)
    drawRoundedBox(
        rect: cardRect,
        radius: 12,
        fill: hexColor(0x131F35, alpha: 0.92),
        stroke: hexColor(kpi.accentHex, alpha: 0.42),
        lineWidth: 1.2
    )
    // Top accent bar
    drawRoundedBox(
        rect: topRect(cardX + 16, 294, 28, 3.5),
        radius: 1.75,
        fill: hexColor(kpi.accentHex)
    )
    drawText(
        kpi.label,
        in: topRect(cardX + 16, 306, 168, 16),
        font: monoBold11,
        color: hexColor(kpi.accentHex),
        kern: 0.8
    )
    drawText(
        kpi.value,
        in: topRect(cardX + 16, 329, 168, 38),
        font: monoBold30,
        color: hexColor(0xF8FAFC)
    )
    drawText(
        kpi.detail,
        in: topRect(cardX + 16, 375, 168, 18),
        font: sansReg12,
        color: hexColor(0x94A3B8)
    )
}

// Architectural Pipeline Strip (y: 426..502)
let pipeRect = topRect(56, 426, 628, 76)
drawRoundedBox(
    rect: pipeRect,
    radius: 12,
    fill: hexColor(0x111C31, alpha: 0.90),
    stroke: hexColor(0x334155, alpha: 0.85),
    lineWidth: 1.1
)
drawText(
    "L1 OPTICAL PII FIREWALL  →  L2 APPLE FM / GEMINI NANO  →  L3 RXNORM GATE",
    in: topRect(74, 442, 594, 18),
    font: monoBold11,
    color: hexColor(0x34D399),
    kern: 0.35
)
drawText(
    "Cloud Gemini FDA Search Grounding & Caregiver TTS escalate anonymized generic pairs ONLY.",
    in: topRect(74, 468, 594, 20),
    font: sansReg12,
    color: hexColor(0xCBD5E1)
)

// MARK: - Right Column: Clinical Safety Instrument Card (5,300 / 4,000 mg/day APAP Breach)

let panelX: CGFloat = 716
let panelW: CGFloat = 428
let panelRect = topRect(panelX, 48, panelW, 454)
drawRoundedBox(
    rect: panelRect,
    radius: 16,
    fill: hexColor(0x0D1628, alpha: 0.96),
    stroke: hexColor(0xEF4444, alpha: 0.65),
    lineWidth: 1.6
)

// Crimson top danger accent bar inside card
drawRoundedBox(
    rect: topRect(panelX + 18, 58, panelW - 36, 4),
    radius: 2,
    fill: hexColor(0xEF4444)
)

// Header Row inside card
drawRoundedBox(
    rect: topRect(panelX + 24, 79, 10, 10),
    radius: 5,
    fill: hexColor(0xEF4444)
)
drawText(
    "APAP CEILING BREACH",
    in: topRect(panelX + 42, 76, 210, 18),
    font: monoBold12,
    color: hexColor(0xFCA5A5),
    kern: 0.7
)

// Rule ID Pill
drawRoundedBox(
    rect: topRect(panelX + 258, 72, 146, 24),
    radius: 6,
    fill: hexColor(0x7F1D1D, alpha: 0.80),
    stroke: hexColor(0xEF4444, alpha: 0.65),
    lineWidth: 1.0
)
drawText(
    "RXN-CEILING-APAP",
    in: topRect(panelX + 260, 77, 142, 16),
    font: monoBold10,
    color: hexColor(0xFECACA),
    alignment: .center,
    kern: 0.3
)

// Main Numeric Readout: "5,300" + "/ 4,000 mg/day"
drawText(
    "5,300",
    in: topRect(panelX + 24, 106, 152, 54),
    font: monoBold46,
    color: hexColor(0xEF4444),
    kern: -1.0
)
drawText(
    "/ 4,000 mg/day",
    in: topRect(panelX + 178, 127, 224, 28),
    font: monoSemi19,
    color: hexColor(0x94A3B8)
)
drawText(
    "Acetaminophen Hepatotoxicity Risk · +1,300 mg OVER",
    in: topRect(panelX + 24, 164, 380, 20),
    font: sansSemi13,
    color: hexColor(0xFCA5A5)
)

// Visual Toxicity Ceiling Gauge Bar (y: 198..244)
let barX = panelX + 24
let barY: CGFloat = 198
let barW: CGFloat = panelW - 48
let barH: CGFloat = 22

// Track
drawRoundedBox(
    rect: topRect(barX, barY, barW, barH),
    radius: 11,
    fill: hexColor(0x1E293B)
)

// Gradient Fill clipped to rounded bar
cg.saveGState()
let fillClipPath = NSBezierPath(roundedRect: topRect(barX, barY, barW, barH), xRadius: 11, yRadius: 11)
fillClipPath.addClip()
if let gaugeGradient = CGGradient(
    colorsSpace: colorSpace,
    colors: [
        hexColor(0x10B981).cgColor,
        hexColor(0xF59E0B).cgColor,
        hexColor(0xEF4444).cgColor,
        hexColor(0xDC2626).cgColor,
    ] as CFArray,
    locations: [0.0, 0.56, 0.76, 1.0]
) {
    cg.drawLinearGradient(
        gaugeGradient,
        start: topPoint(barX, barY),
        end: topPoint(barX + barW, barY),
        options: []
    )
}
cg.restoreGState()

// FDA 4,000 mg ceiling threshold tick at 4000/5300 = 75.47%
let tickX = barX + barW * (4000.0 / 5300.0)
drawRoundedBox(
    rect: topRect(tickX - 1.5, barY - 4, 3, barH + 8),
    radius: 1.5,
    fill: hexColor(0xF8FAFC)
)
drawText(
    "0 mg",
    in: topRect(barX, barY + 26, 60, 15),
    font: monoMed11,
    color: hexColor(0x64748B)
)
drawText(
    "4,000 MAX",
    in: topRect(tickX - 66, barY + 26, 72, 15),
    font: monoBold10,
    color: hexColor(0xF8FAFC),
    alignment: .right
)
drawText(
    "5,300 mg",
    in: topRect(barX + barW - 68, barY + 26, 68, 15),
    font: monoBold10,
    color: hexColor(0xFCA5A5),
    alignment: .right
)

// Reconciled Source Rows (Discharge vs Home OTC)
struct SourceRow {
    let badge: String
    let badgeColor: UInt32
    let drug: String
    let daily: String
    let proof: String
}

let sourceRows: [SourceRow] = [
    SourceRow(
        badge: "DISCHARGE RX",
        badgeColor: 0x38BDF8,
        drug: "Norco 5/325 mg",
        daily: "1,300 mg/d",
        proof: "[REDACTED_NAME] · ON_DEVICE · 0 B"
    ),
    SourceRow(
        badge: "HOME OTC BOTTLE",
        badgeColor: 0xF59E0B,
        drug: "Tylenol Extra Strength 500",
        daily: "4,000 mg/d",
        proof: "[REDACTED_DOB]  · ON_DEVICE · 0 B"
    ),
]

for (idx, row) in sourceRows.enumerated() {
    let rowY = 256.0 + CGFloat(idx) * 74.0
    drawRoundedBox(
        rect: topRect(panelX + 24, rowY, panelW - 48, 64),
        radius: 10,
        fill: hexColor(0x162238, alpha: 0.92),
        stroke: hexColor(0x334155, alpha: 0.75),
        lineWidth: 1.0
    )
    drawText(
        row.badge,
        in: topRect(panelX + 36, rowY + 8, 160, 14),
        font: monoBold10,
        color: hexColor(row.badgeColor),
        kern: 0.6
    )
    drawText(
        row.drug,
        in: topRect(panelX + 36, rowY + 24, 240, 20),
        font: sansBold15,
        color: hexColor(0xF8FAFC)
    )
    drawText(
        row.daily,
        in: topRect(panelX + 280, rowY + 24, 112, 20),
        font: monoBold13,
        color: hexColor(0xFCA5A5),
        alignment: .right
    )
    drawText(
        row.proof,
        in: topRect(panelX + 36, rowY + 45, 356, 15),
        font: monoMed11,
        color: hexColor(0x34D399)
    )
}

// Live Wire-Inspector Terminal Strip inside Right Card (y: 410..484)
drawRoundedBox(
    rect: topRect(panelX + 24, 410, panelW - 48, 74),
    radius: 10,
    fill: hexColor(0x070D19),
    stroke: hexColor(0x10B981, alpha: 0.45),
    lineWidth: 1.1
)
drawText(
    "WIRE AUDIT // pii_bytes: 0 · sha256: verified",
    in: topRect(panelX + 36, 420, 356, 16),
    font: monoBold11,
    color: hexColor(0x34D399)
)
drawText(
    "CLOUD ESCALATION: [\"acetaminophen\",\"hydrocodone\"]",
    in: topRect(panelX + 36, 440, 356, 16),
    font: monoMed11,
    color: hexColor(0x7DD3FC)
)
drawText(
    "ONLY_IN_CLOUD · FDA Search Grounding + Gemini TTS",
    in: topRect(panelX + 36, 460, 356, 16),
    font: monoMed11,
    color: hexColor(0x94A3B8)
)

// MARK: - Bottom Firebase Critical-Path Pill Strip (y: 530..596)

cg.saveGState()
cg.setStrokeColor(hexColor(0x334155, alpha: 0.60).cgColor)
cg.setLineWidth(1.0)
cg.move(to: topPoint(56, 526))
cg.addLine(to: topPoint(W - 56, 526))
cg.strokePath()
cg.restoreGState()

struct StackPill {
    let title: String
    let dotHex: UInt32
    let width: CGFloat
}

let stackPills: [StackPill] = [
    StackPill(title: "Firebase AI Logic", dotHex: 0x10B981, width: 178),
    StackPill(title: "App Check", dotHex: 0x38BDF8, width: 126),
    StackPill(title: "Firestore Offline", dotHex: 0xF59E0B, width: 174),
    StackPill(title: "Remote Config", dotHex: 0xA78BFA, width: 152),
]

var pillCursorX: CGFloat = 56
for pill in stackPills {
    drawRoundedBox(
        rect: topRect(pillCursorX, 546, pill.width, 36),
        radius: 18,
        fill: hexColor(0x162238, alpha: 0.92),
        stroke: hexColor(0x334155, alpha: 0.90),
        lineWidth: 1.1
    )
    drawRoundedBox(
        rect: topRect(pillCursorX + 14, 560, 8, 8),
        radius: 4,
        fill: hexColor(pill.dotHex)
    )
    drawText(
        pill.title,
        in: topRect(pillCursorX + 29, 555, pill.width - 36, 18),
        font: monoSemi12,
        color: hexColor(0xE2E8F0)
    )
    pillCursorX += pill.width + 12
}

// Right-aligned license & App Store 1.4.2 compliance footer
drawText(
    "Apache-2.0 · Non-Diagnostic (Guideline 1.4.2)",
    in: topRect(760, 556, 384, 18),
    font: monoMed11,
    color: hexColor(0x94A3B8),
    alignment: .right
)

NSGraphicsContext.restoreGraphicsState()

// MARK: - Encode & Write PNG

guard let pngData = bitmapRep.representation(using: .png, properties: [:]) else {
    fputs("ERROR: Failed to encode 1200x630 PNG output.\n", stderr)
    exit(1)
}

do {
    try FileManager.default.createDirectory(
        at: outputURL.deletingLastPathComponent(),
        withIntermediateDirectories: true
    )
    try pngData.write(to: outputURL, options: .atomic)
    print("Generated 1200x630 Open Graph preview card: \(outputURL.path) (\(pngData.count) bytes)")
} catch {
    fputs("ERROR: Failed writing PNG to \(outputURL.path): \(error.localizedDescription)\n", stderr)
    exit(1)
}
