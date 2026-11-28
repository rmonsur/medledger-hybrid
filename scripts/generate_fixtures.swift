#!/usr/bin/env swift
import Foundation
import AppKit
import CoreGraphics

// MARK: - Output Models

struct PIIRegion: Codable {
    let label: String
    let fieldType: String
    let text: String
    let x: Double
    let y: Double
    let width: Double
    let height: Double
}

struct GenericComponent: Codable {
    let name: String
    let strengthMg: Double
}

struct ExpectedMedicationItem: Codable {
    let brandName: String
    let genericIngredients: [GenericComponent]
    let sigRaw: String
    let dosesPerDay: Double
    let dailyTotalMg: Double
    let dailyTotalsByIngredient: [String: Double]
    let sourceType: String
}

struct FixtureEntry: Codable {
    let id: String
    let title: String
    let subtitle: String
    let imageFile: String
    let sourceType: String
    let scenarioTag: String
    let region: String
    let rawOcrText: String
    let piiRegions: [PIIRegion]
    let expectedItems: [ExpectedMedicationItem]

    init(
        id: String,
        title: String,
        subtitle: String,
        imageFile: String,
        sourceType: String,
        scenarioTag: String,
        region: String = "US",
        rawOcrText: String,
        piiRegions: [PIIRegion],
        expectedItems: [ExpectedMedicationItem]
    ) {
        self.id = id
        self.title = title
        self.subtitle = subtitle
        self.imageFile = imageFile
        self.sourceType = sourceType
        self.scenarioTag = scenarioTag
        self.region = region
        self.rawOcrText = rawOcrText
        self.piiRegions = piiRegions
        self.expectedItems = expectedItems
    }
}

// MARK: - Canvas Helper

final class LabelCanvas {
    let width: Int = 1200
    let height: Int = 800
    let rep: NSBitmapImageRep
    let baseCtx: NSGraphicsContext
    let flippedCtx: NSGraphicsContext
    let cg: CGContext
    private(set) var piiRegions: [PIIRegion] = []

    init() {
        rep = NSBitmapImageRep(
            bitmapDataPlanes: nil,
            pixelsWide: width,
            pixelsHigh: height,
            bitsPerSample: 8,
            samplesPerPixel: 4,
            hasAlpha: true,
            isPlanar: false,
            colorSpaceName: .deviceRGB,
            bytesPerRow: 0,
            bitsPerPixel: 0
        )!
        baseCtx = NSGraphicsContext(bitmapImageRep: rep)!
        cg = baseCtx.cgContext
        // Flip coordinate space to Top-Left origin (0,0) matching Web Canvas and SwiftUI
        cg.translateBy(x: 0, y: CGFloat(height))
        cg.scaleBy(x: 1, y: -1)
        flippedCtx = NSGraphicsContext(cgContext: cg, flipped: true)
        NSGraphicsContext.current = flippedCtx
    }

    func fillRect(_ rect: CGRect, color: NSColor, radius: CGFloat = 0) {
        color.setFill()
        if radius > 0 {
            NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius).fill()
        } else {
            NSBezierPath(rect: rect).fill()
        }
    }

    func strokeRect(_ rect: CGRect, color: NSColor, lineWidth: CGFloat = 1.5, radius: CGFloat = 0) {
        color.setStroke()
        let path = radius > 0
            ? NSBezierPath(roundedRect: rect, xRadius: radius, yRadius: radius)
            : NSBezierPath(rect: rect)
        path.lineWidth = lineWidth
        path.stroke()
    }

    func fillGradient(_ rect: CGRect, top: NSColor, bottom: NSColor) {
        guard let grad = NSGradient(starting: top, ending: bottom) else { return }
        grad.draw(in: rect, angle: 90)
    }

    func drawLine(from p1: CGPoint, to p2: CGPoint, color: NSColor, width: CGFloat = 1.0) {
        color.setStroke()
        let path = NSBezierPath()
        path.lineWidth = width
        path.move(to: p1)
        path.line(to: p2)
        path.stroke()
    }

    @discardableResult
    func drawText(
        _ text: String,
        at point: CGPoint,
        font: NSFont,
        color: NSColor = NSColor(hex: 0x111827),
        maxWidth: CGFloat? = nil
    ) -> CGRect {
        let style = NSMutableParagraphStyle()
        style.lineBreakMode = .byWordWrapping
        style.lineSpacing = 3
        let attrs: [NSAttributedString.Key: Any] = [
            .font: font,
            .foregroundColor: color,
            .paragraphStyle: style
        ]
        let attrStr = NSAttributedString(string: text, attributes: attrs)
        if let mw = maxWidth {
            let bounds = attrStr.boundingRect(
                with: NSSize(width: mw, height: 1000),
                options: [.usesLineFragmentOrigin, .usesFontLeading],
                context: nil
            )
            let drawRect = CGRect(x: point.x, y: point.y, width: ceil(mw), height: ceil(bounds.height) + 4)
            attrStr.draw(with: drawRect, options: [.usesLineFragmentOrigin, .usesFontLeading], context: nil)
            return CGRect(x: point.x, y: point.y, width: min(ceil(bounds.width), mw), height: ceil(bounds.height))
        } else {
            let size = attrStr.size()
            let drawRect = CGRect(x: point.x, y: point.y, width: ceil(size.width) + 2, height: ceil(size.height) + 2)
            attrStr.draw(at: point)
            return drawRect
        }
    }

    func drawPIIText(
        label: String,
        fieldType: String,
        text: String,
        at point: CGPoint,
        font: NSFont,
        color: NSColor = NSColor(hex: 0x0F172A),
        maxWidth: CGFloat? = nil
    ) {
        let drawn = drawText(text, at: point, font: font, color: color, maxWidth: maxWidth)
        let padX: CGFloat = 6
        let padY: CGFloat = 4
        let rx = max(0, drawn.origin.x - padX)
        let ry = max(0, drawn.origin.y - padY)
        let rw = min(CGFloat(width) - rx, drawn.width + padX * 2)
        let rh = min(CGFloat(height) - ry, drawn.height + padY * 2)
        piiRegions.append(
            PIIRegion(
                label: label,
                fieldType: fieldType,
                text: text,
                x: round4(Double(rx) / Double(width)),
                y: round4(Double(ry) / Double(height)),
                width: round4(Double(rw) / Double(width)),
                height: round4(Double(rh) / Double(height))
            )
        )
    }

    func drawBarcode(in rect: CGRect, seed: UInt64) {
        fillRect(rect, color: .white)
        strokeRect(rect, color: NSColor(hex: 0xCBD5E1), lineWidth: 1)
        var x = rect.minX + 10
        var s = seed
        while x < rect.maxX - 12 {
            s = s &* 6364136223846793005 &+ 1442695040888963407
            let barW: CGFloat = ((s >> 32) % 3 == 0) ? 4.0 : (((s >> 33) % 2 == 0) ? 2.5 : 1.5)
            let gapW: CGFloat = ((s >> 35) % 2 == 0) ? 2.5 : 4.0
            if x + barW < rect.maxX - 10 {
                fillRect(CGRect(x: x, y: rect.minY + 8, width: barW, height: rect.height - 16), color: NSColor(hex: 0x111827))
            }
            x += barW + gapW
        }
    }

    func drawShadowCard(_ rect: CGRect, radius: CGFloat = 14) {
        // Subtle layered shadow
        fillRect(rect.offsetBy(dx: 0, dy: 8), color: NSColor(white: 0, alpha: 0.08), radius: radius)
        fillRect(rect.offsetBy(dx: 0, dy: 3), color: NSColor(white: 0, alpha: 0.10), radius: radius)
        fillRect(rect, color: .white, radius: radius)
        strokeRect(rect, color: NSColor(hex: 0xCBD5E1), lineWidth: 1.5, radius: radius)
    }

    func drawFooterWatermark(in rect: CGRect) {
        drawText(
            "SYNTHETIC CLINICAL TEST FIXTURE — FICTIONAL PATIENT METADATA — MEDLEDGER HYBRID",
            at: CGPoint(x: rect.minX + 24, y: rect.maxY - 26),
            font: .systemFont(ofSize: 11, weight: .semibold),
            color: NSColor(hex: 0x64748B)
        )
    }

    func savePNG(to paths: [String]) throws {
        NSGraphicsContext.current = nil
        guard let pngData = rep.representation(using: .png, properties: [:]) else {
            throw NSError(domain: "LabelCanvas", code: 1, userInfo: [NSLocalizedDescriptionKey: "Failed to encode PNG"])
        }
        let fm = FileManager.default
        for path in paths {
            let dir = (path as NSString).deletingLastPathComponent
            try fm.createDirectory(atPath: dir, withIntermediateDirectories: true)
            try pngData.write(to: URL(fileURLWithPath: path))
        }
    }

    private func round4(_ v: Double) -> Double {
        (v * 10000.0).rounded() / 10000.0
    }
}

extension NSColor {
    convenience init(hex: Int, alpha: CGFloat = 1.0) {
        let r = CGFloat((hex >> 16) & 0xFF) / 255.0
        let g = CGFloat((hex >> 8) & 0xFF) / 255.0
        let b = CGFloat(hex & 0xFF) / 255.0
        self.init(calibratedRed: r, green: g, blue: b, alpha: alpha)
    }
}

// MARK: - Fixture 1: Norco 5/325 Rx Bottle

func buildFixture1(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xE6ECF2), bottom: NSColor(hex: 0xD2DCE7))
    // Amber bottle flanks left & right
    c.fillRect(CGRect(x: 34, y: 68, width: 58, height: 664), color: NSColor(hex: 0x9A4E12), radius: 22)
    c.fillRect(CGRect(x: 1108, y: 68, width: 58, height: 664), color: NSColor(hex: 0x9A4E12), radius: 22)
    c.fillRect(CGRect(x: 50, y: 90, width: 14, height: 620), color: NSColor(hex: 0xC97324, alpha: 0.45), radius: 6)

    let card = CGRect(x: 78, y: 48, width: 1044, height: 704)
    c.drawShadowCard(card, radius: 14)

    // Pharmacy header banner
    let header = CGRect(x: card.minX, y: card.minY, width: card.width, height: 106)
    c.fillRect(header, color: NSColor(hex: 0x0F3D5E), radius: 14)
    c.fillRect(CGRect(x: card.minX, y: card.minY + 80, width: card.width, height: 26), color: NSColor(hex: 0x0F3D5E))

    // Rx Emblem
    c.fillRect(CGRect(x: card.minX + 26, y: card.minY + 20, width: 66, height: 66), color: NSColor(hex: 0xDC2626), radius: 12)
    c.drawText("Rx", at: CGPoint(x: card.minX + 40, y: card.minY + 32), font: .systemFont(ofSize: 32, weight: .heavy), color: .white)

    c.drawText("CASCADE VALLEY PHARMACY #418", at: CGPoint(x: card.minX + 112, y: card.minY + 22), font: .systemFont(ofSize: 28, weight: .bold), color: .white)
    c.drawText("1420 NW Burnside St, Portland, OR 97209  •  Pharmacy Phone: (503) 555-0199  •  DEA# BC-9041822", at: CGPoint(x: card.minX + 112, y: card.minY + 62), font: .systemFont(ofSize: 15, weight: .medium), color: NSColor(hex: 0xCBD5E1))

    // Patient & Rx Metadata (Left Column)
    let leftX = card.minX + 32
    let metaY = card.minY + 128

    c.drawText("RX NUMBER:", at: CGPoint(x: leftX, y: metaY), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "RX-8842109", at: CGPoint(x: leftX + 112, y: metaY - 3), font: .monospacedSystemFont(ofSize: 21, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PATIENT:", at: CGPoint(x: leftX, y: metaY + 42), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: leftX + 112, y: metaY + 37), font: .systemFont(ofSize: 24, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("DOB:", at: CGPoint(x: leftX + 355, y: metaY + 42), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "04/12/1949", at: CGPoint(x: leftX + 408, y: metaY + 39), font: .monospacedSystemFont(ofSize: 19, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawText("ADDRESS:", at: CGPoint(x: leftX, y: metaY + 84), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Home Address", fieldType: "ADDRESS", text: "742 Evergreen Terrace, Apt 4B, Portland, OR 97205", at: CGPoint(x: leftX + 112, y: metaY + 82), font: .systemFont(ofSize: 16, weight: .medium), color: NSColor(hex: 0x1E293B))

    c.drawText("PHONE:", at: CGPoint(x: leftX, y: metaY + 120), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(503) 555-0148", at: CGPoint(x: leftX + 112, y: metaY + 118), font: .monospacedSystemFont(ofSize: 16, weight: .semibold), color: NSColor(hex: 0x1E293B))

    c.drawText("PRESCRIBER:", at: CGPoint(x: leftX + 295, y: metaY + 120), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Prescriber", fieldType: "PRESCRIBER", text: "Dr. Hannah Patel, MD", at: CGPoint(x: leftX + 405, y: metaY + 118), font: .systemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x1E293B))

    // Right Column: Barcode & Dispense Info
    let rightX = card.maxX - 308
    c.drawBarcode(in: CGRect(x: rightX, y: metaY - 6, width: 276, height: 68), seed: 8842109)
    c.fillRect(CGRect(x: rightX, y: metaY + 74, width: 276, height: 76), color: NSColor(hex: 0xF8FAFC), radius: 8)
    c.strokeRect(CGRect(x: rightX, y: metaY + 74, width: 276, height: 76), color: NSColor(hex: 0xCBD5E1), lineWidth: 1, radius: 8)
    c.drawText("FILLED: 11/25/2026   •   QTY: 28", at: CGPoint(x: rightX + 14, y: metaY + 86), font: .monospacedSystemFont(ofSize: 14, weight: .bold), color: NSColor(hex: 0x0F172A))
    c.drawText("REFILLS: 0   •   SCHEDULE C-II", at: CGPoint(x: rightX + 14, y: metaY + 114), font: .monospacedSystemFont(ofSize: 14, weight: .bold), color: NSColor(hex: 0xB91C1C))

    // Divider
    c.drawLine(from: CGPoint(x: leftX, y: metaY + 166), to: CGPoint(x: card.maxX - 32, y: metaY + 166), color: NSColor(hex: 0xCBD5E1), width: 1.5)

    // Drug & Sig Box (High Contrast Pharmacy Highlight)
    let drugBox = CGRect(x: leftX, y: metaY + 184, width: 676, height: 274)
    c.fillRect(drugBox, color: NSColor(hex: 0xFEFCE8), radius: 10)
    c.strokeRect(drugBox, color: NSColor(hex: 0xCA8A04), lineWidth: 2, radius: 10)

    c.drawText("NORCO 5/325 MG TABLETS", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 20), font: .systemFont(ofSize: 34, weight: .heavy), color: NSColor(hex: 0x0F172A))
    c.drawText("Generic: Hydrocodone Bitartrate 5 mg / Acetaminophen 325 mg", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 68), font: .systemFont(ofSize: 18, weight: .semibold), color: NSColor(hex: 0x334155))

    c.drawLine(from: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 106), to: CGPoint(x: drugBox.maxX - 22, y: drugBox.minY + 106), color: NSColor(hex: 0xEAB308), width: 1.5)

    c.drawText("DIRECTIONS FOR USE (SIG):", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 120), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x854D0E))
    c.drawText("TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 144), font: .systemFont(ofSize: 23, weight: .bold), color: NSColor(hex: 0x0F172A), maxWidth: 630)

    c.drawText("Imprint: White oblong tablet marked \"M365\" • Mfg: Mallinckrodt Pharmaceuticals", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 228), font: .systemFont(ofSize: 14, weight: .medium), color: NSColor(hex: 0x475569))

    // Auxiliary Warning Stickers (Right Column)
    let warn1 = CGRect(x: rightX, y: metaY + 184, width: 276, height: 126)
    c.fillRect(warn1, color: NSColor(hex: 0xDC2626), radius: 10)
    c.drawText("ACETAMINOPHEN WARNING", at: CGPoint(x: warn1.minX + 16, y: warn1.minY + 14), font: .systemFont(ofSize: 15, weight: .heavy), color: .white)
    c.drawText("Contains 325 mg Acetaminophen per tablet. Do not combine with Tylenol or other APAP products. Max 4,000 mg/day from all sources.", at: CGPoint(x: warn1.minX + 16, y: warn1.minY + 42), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0xFEF2F2), maxWidth: 244)

    let warn2 = CGRect(x: rightX, y: metaY + 328, width: 276, height: 130)
    c.fillRect(warn2, color: NSColor(hex: 0xFACC15), radius: 10)
    c.strokeRect(warn2, color: NSColor(hex: 0xA16207), lineWidth: 1.5, radius: 10)
    c.drawText("CAUTION: OPIOID ANALGESIC", at: CGPoint(x: warn2.minX + 16, y: warn2.minY + 14), font: .systemFont(ofSize: 15, weight: .heavy), color: NSColor(hex: 0x1E293B))
    c.drawText("May cause drowsiness or dizziness. Avoid alcohol and sedatives while taking this prescription.", at: CGPoint(x: warn2.minX + 16, y: warn2.minY + 42), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0x1E293B), maxWidth: 244)

    // Bottom info bar
    c.drawText("DISCARD AFTER: 11/25/2027   •   NDC: 00406-0123-01   •   RPh: K. Sato, PharmD", at: CGPoint(x: leftX, y: card.maxY - 66), font: .monospacedSystemFont(ofSize: 13, weight: .medium), color: NSColor(hex: 0x475569))
    c.drawFooterWatermark(in: card)

    let filename = "norco-5-325-bottle.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
CASCADE VALLEY PHARMACY #418
1420 NW Burnside St, Portland, OR 97209 (503) 555-0199
RX NUMBER: RX-8842109
PATIENT: Eleanor Vance
DOB: 04/12/1949
ADDRESS: 742 Evergreen Terrace, Apt 4B, Portland, OR 97205
PHONE: (503) 555-0148
PRESCRIBER: Dr. Hannah Patel, MD
FILLED: 11/25/2026 QTY: 28 REFILLS: 0 SCHEDULE C-II
NORCO 5/325 MG TABLETS
Generic: Hydrocodone Bitartrate 5 mg / Acetaminophen 325 mg
TAKE 1 TABLET BY MOUTH EVERY 6 HOURS AS NEEDED FOR PAIN
ACETAMINOPHEN WARNING: Contains 325 mg Acetaminophen per tablet. Max 4,000 mg/day from all sources.
"""

    return FixtureEntry(
        id: "fixture-norco-5-325",
        title: "Norco 5/325 mg (Rx Pill Bottle)",
        subtitle: "Post-Op Opioid/APAP • 1,300 mg/day Acetaminophen",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "flagship-apap-overdose",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Norco 5/325",
                genericIngredients: [
                    GenericComponent(name: "hydrocodone", strengthMg: 5),
                    GenericComponent(name: "acetaminophen", strengthMg: 325)
                ],
                sigRaw: "Take 1 tablet by mouth every 6 hours as needed for pain",
                dosesPerDay: 4,
                dailyTotalMg: 1300,
                dailyTotalsByIngredient: ["hydrocodone": 20, "acetaminophen": 1300],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Fixture 2: Tylenol Extra Strength 500 mg OTC Bottle

func buildFixture2(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xF3EDE4), bottom: NSColor(hex: 0xDFD5C8))
    // White OTC bottle flanks with red cap edge accent
    c.fillRect(CGRect(x: 36, y: 68, width: 56, height: 664), color: NSColor(hex: 0xC8102E), radius: 20)
    c.fillRect(CGRect(x: 1108, y: 68, width: 56, height: 664), color: NSColor(hex: 0xC8102E), radius: 20)

    let card = CGRect(x: 78, y: 48, width: 1044, height: 704)
    c.drawShadowCard(card, radius: 14)

    // Crimson Tylenol Brand Banner
    let header = CGRect(x: card.minX, y: card.minY, width: card.width, height: 126)
    c.fillRect(header, color: NSColor(hex: 0xC8102E), radius: 14)
    c.fillRect(CGRect(x: card.minX, y: card.minY + 96, width: card.width, height: 30), color: NSColor(hex: 0xC8102E))

    c.drawText("TYLENOL", at: CGPoint(x: card.minX + 34, y: card.minY + 18), font: .systemFont(ofSize: 46, weight: .black), color: .white)
    // Yellow Extra Strength Pill Badge
    c.fillRect(CGRect(x: card.minX + 275, y: card.minY + 26, width: 255, height: 42), color: NSColor(hex: 0xFACC15), radius: 21)
    c.drawText("EXTRA STRENGTH", at: CGPoint(x: card.minX + 298, y: card.minY + 35), font: .systemFont(ofSize: 22, weight: .black), color: NSColor(hex: 0x7F1D1D))

    c.drawText("Acetaminophen 500 mg Caplets  •  Pain Reliever / Fever Reducer  •  100 Caplets", at: CGPoint(x: card.minX + 34, y: card.minY + 82), font: .systemFont(ofSize: 18, weight: .semibold), color: NSColor(hex: 0xFEE2E2))

    // 500 mg badge right
    c.fillRect(CGRect(x: card.maxX - 188, y: card.minY + 24, width: 156, height: 74), color: .white, radius: 12)
    c.drawText("500 mg", at: CGPoint(x: card.maxX - 168, y: card.minY + 34), font: .systemFont(ofSize: 32, weight: .black), color: NSColor(hex: 0xC8102E))
    c.drawText("PER CAPLET", at: CGPoint(x: card.maxX - 154, y: card.minY + 73), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))

    // Left Column: Drug Facts FDA Box
    let dfBox = CGRect(x: card.minX + 30, y: card.minY + 152, width: 610, height: 500)
    c.fillRect(dfBox, color: .white, radius: 6)
    c.strokeRect(dfBox, color: NSColor(hex: 0x111827), lineWidth: 2.5, radius: 6)

    c.drawText("Drug Facts", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 10), font: .systemFont(ofSize: 28, weight: .black), color: NSColor(hex: 0x111827))
    c.drawLine(from: CGPoint(x: dfBox.minX, y: dfBox.minY + 52), to: CGPoint(x: dfBox.maxX, y: dfBox.minY + 52), color: NSColor(hex: 0x111827), width: 6)

    c.drawText("Active ingredient (in each caplet)", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 62), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x111827))
    c.drawText("Purpose", at: CGPoint(x: dfBox.maxX - 140, y: dfBox.minY + 62), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x111827))
    c.drawText("Acetaminophen 500 mg", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 86), font: .systemFont(ofSize: 21, weight: .heavy), color: NSColor(hex: 0xB91C1C))
    c.drawText("Pain reliever/fever reducer", at: CGPoint(x: dfBox.maxX - 210, y: dfBox.minY + 90), font: .systemFont(ofSize: 14, weight: .medium), color: NSColor(hex: 0x334155))

    c.drawLine(from: CGPoint(x: dfBox.minX, y: dfBox.minY + 124), to: CGPoint(x: dfBox.maxX, y: dfBox.minY + 124), color: NSColor(hex: 0x111827), width: 2)

    // Highlighted Directions Panel
    let dirBox = CGRect(x: dfBox.minX + 16, y: dfBox.minY + 138, width: dfBox.width - 32, height: 148)
    c.fillRect(dirBox, color: NSColor(hex: 0xFEF9C3), radius: 8)
    c.strokeRect(dirBox, color: NSColor(hex: 0xCA8A04), lineWidth: 1.5, radius: 8)
    c.drawText("Directions (Adults and children 12 years and over):", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 12), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x854D0E))
    c.drawText("TAKE 2 CAPLETS BY MOUTH EVERY 6 HOURS WHILE SYMPTOMS LAST", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 38), font: .systemFont(ofSize: 22, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: dirBox.width - 28)
    c.drawText("• Do not take more than 8 caplets (4,000 mg) in 24 hours unless directed by a doctor.", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 108), font: .systemFont(ofSize: 14, weight: .semibold), color: NSColor(hex: 0x334155), maxWidth: dirBox.width - 28)

    // Liver warning panel
    let liverBox = CGRect(x: dfBox.minX + 16, y: dfBox.minY + 304, width: dfBox.width - 32, height: 174)
    c.fillRect(liverBox, color: NSColor(hex: 0xFEF2F2), radius: 8)
    c.strokeRect(liverBox, color: NSColor(hex: 0xDC2626), lineWidth: 2, radius: 8)
    c.drawText("WARNINGS — LIVER WARNING", at: CGPoint(x: liverBox.minX + 14, y: liverBox.minY + 12), font: .systemFont(ofSize: 16, weight: .black), color: NSColor(hex: 0x991B1B))
    c.drawText("This product contains acetaminophen. Severe liver damage may occur if you take:\n• more than 4,000 mg of acetaminophen in 24 hours\n• with other drugs containing acetaminophen (e.g., Norco, Vicodin, Percocet)\n• 3 or more alcoholic drinks every day while using this product.", at: CGPoint(x: liverBox.minX + 14, y: liverBox.minY + 40), font: .systemFont(ofSize: 14.5, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: liverBox.width - 28)

    // Right Column: Pharmacy OTC Pickup Sticker (with synthetic PII!)
    let sticker = CGRect(x: dfBox.maxX + 26, y: card.minY + 152, width: 348, height: 368)
    c.fillRect(sticker, color: NSColor(hex: 0xF8FAFC), radius: 10)
    c.strokeRect(sticker, color: NSColor(hex: 0x0284C7), lineWidth: 2, radius: 10)

    c.fillRect(CGRect(x: sticker.minX, y: sticker.minY, width: sticker.width, height: 50), color: NSColor(hex: 0x0369A1), radius: 10)
    c.fillRect(CGRect(x: sticker.minX, y: sticker.minY + 30, width: sticker.width, height: 20), color: NSColor(hex: 0x0369A1))
    c.drawText("PHARMACY OTC PICKUP LABEL", at: CGPoint(x: sticker.minX + 18, y: sticker.minY + 14), font: .systemFont(ofSize: 16, weight: .bold), color: .white)

    let sx = sticker.minX + 18
    var sy = sticker.minY + 68

    c.drawText("OTC REF#:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "OTC-441092", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 18, weight: .bold), color: NSColor(hex: 0x0F172A))

    sy += 44
    c.drawText("PATIENT:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: sx + 96, y: sy - 4), font: .systemFont(ofSize: 22, weight: .bold), color: NSColor(hex: 0x0F172A))

    sy += 46
    c.drawText("DOB:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "04/12/1949", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 18, weight: .semibold), color: NSColor(hex: 0x0F172A))

    sy += 44
    c.drawText("PHONE:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(503) 555-0148", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x0F172A))

    sy += 48
    c.drawBarcode(in: CGRect(x: sx, y: sy, width: sticker.width - 36, height: 60), seed: 441092)
    c.drawText("Purchased: 11/20/2026 • Cascade Valley Pharmacy", at: CGPoint(x: sx, y: sy + 70), font: .systemFont(ofSize: 12, weight: .medium), color: NSColor(hex: 0x475569))

    // Bottom right callout
    let noteBox = CGRect(x: dfBox.maxX + 26, y: sticker.maxY + 18, width: 348, height: 114)
    c.fillRect(noteBox, color: NSColor(hex: 0xFFF7ED), radius: 10)
    c.strokeRect(noteBox, color: NSColor(hex: 0xEA580C), lineWidth: 1.5, radius: 10)
    c.drawText("HOME CABINET OTC BOTTLE", at: CGPoint(x: noteBox.minX + 16, y: noteBox.minY + 14), font: .systemFont(ofSize: 14, weight: .heavy), color: NSColor(hex: 0x9A3412))
    c.drawText("Self-managed OTC caplets taken every 6 hours for post-operative aches (8 caplets/day = 4,000 mg APAP).", at: CGPoint(x: noteBox.minX + 16, y: noteBox.minY + 38), font: .systemFont(ofSize: 13.5, weight: .medium), color: NSColor(hex: 0x431407), maxWidth: 316)

    c.drawFooterWatermark(in: card)

    let filename = "tylenol-extra-strength-500-bottle.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
TYLENOL EXTRA STRENGTH 500 MG CAPLETS
Pain Reliever / Fever Reducer - 100 Caplets
Drug Facts
Active ingredient (in each caplet): Acetaminophen 500 mg
Directions: TAKE 2 CAPLETS BY MOUTH EVERY 6 HOURS WHILE SYMPTOMS LAST
Do not take more than 8 caplets (4,000 mg) in 24 hours.
LIVER WARNING: This product contains acetaminophen. Severe liver damage may occur if taken with other drugs containing acetaminophen.
PHARMACY OTC PICKUP LABEL
OTC REF#: OTC-441092
PATIENT: Eleanor Vance
DOB: 04/12/1949
PHONE: (503) 555-0148
"""

    return FixtureEntry(
        id: "fixture-tylenol-500",
        title: "Tylenol Extra Strength 500 mg (OTC Bottle)",
        subtitle: "Home OTC APAP • 4,000 mg/day → 5,300 mg/day w/ Norco!",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "flagship-apap-overdose",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Tylenol Extra Strength 500 mg",
                genericIngredients: [
                    GenericComponent(name: "acetaminophen", strengthMg: 500)
                ],
                sigRaw: "Take 2 caplets by mouth every 6 hours while symptoms last",
                dosesPerDay: 8,
                dailyTotalMg: 4000,
                dailyTotalsByIngredient: ["acetaminophen": 4000],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Fixture 3: Post-Operative Hospital Discharge Medication Summary

func buildFixture3(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xE2E8F0), bottom: NSColor(hex: 0xCBD5E1))

    let card = CGRect(x: 42, y: 28, width: 1116, height: 744)
    c.drawShadowCard(card, radius: 10)

    // Hospital Header Bar
    let header = CGRect(x: card.minX, y: card.minY, width: card.width, height: 92)
    c.fillRect(header, color: NSColor(hex: 0x123B5D), radius: 10)
    c.fillRect(CGRect(x: card.minX, y: card.minY + 72, width: card.width, height: 20), color: NSColor(hex: 0x123B5D))

    // Medical Cross Badge
    c.fillRect(CGRect(x: card.minX + 24, y: card.minY + 18, width: 54, height: 54), color: .white, radius: 10)
    c.fillRect(CGRect(x: card.minX + 44, y: card.minY + 26, width: 14, height: 38), color: NSColor(hex: 0xDC2626), radius: 2)
    c.fillRect(CGRect(x: card.minX + 32, y: card.minY + 38, width: 38, height: 14), color: NSColor(hex: 0xDC2626), radius: 2)

    c.drawText("ST. JUDE MEMORIAL MEDICAL CENTER", at: CGPoint(x: card.minX + 96, y: card.minY + 16), font: .systemFont(ofSize: 25, weight: .heavy), color: .white)
    c.drawText("POST-OPERATIVE HOSPITAL DISCHARGE MEDICATION SUMMARY  •  ORTHOPEDIC RECOVERY UNIT", at: CGPoint(x: card.minX + 96, y: card.minY + 52), font: .systemFont(ofSize: 14.5, weight: .semibold), color: NSColor(hex: 0xBAE6FD))
    c.drawText("DISCHARGE DATE: 11/25/2026", at: CGPoint(x: card.maxX - 246, y: card.minY + 34), font: .monospacedSystemFont(ofSize: 14, weight: .bold), color: NSColor(hex: 0xFEF08A))

    // Patient Demographics Box
    let demoBox = CGRect(x: card.minX + 26, y: card.minY + 108, width: card.width - 52, height: 124)
    c.fillRect(demoBox, color: NSColor(hex: 0xF8FAFC), radius: 8)
    c.strokeRect(demoBox, color: NSColor(hex: 0x94A3B8), lineWidth: 1.5, radius: 8)

    let dx1 = demoBox.minX + 18
    let dx2 = demoBox.minX + 575
    let dy1 = demoBox.minY + 16
    let dy2 = demoBox.minY + 52
    let dy3 = demoBox.minY + 86

    c.drawText("PATIENT NAME:", at: CGPoint(x: dx1, y: dy1), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: dx1 + 126, y: dy1 - 3), font: .systemFont(ofSize: 20, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("DOB:", at: CGPoint(x: dx1 + 335, y: dy1), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "04/12/1949", at: CGPoint(x: dx1 + 382, y: dy1 - 2), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawText("MRN:", at: CGPoint(x: dx2, y: dy1), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Medical Record Number", fieldType: "MRN", text: "MRN-490281", at: CGPoint(x: dx2 + 150, y: dy1 - 2), font: .monospacedSystemFont(ofSize: 17, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("HOME ADDRESS:", at: CGPoint(x: dx1, y: dy2), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Home Address", fieldType: "ADDRESS", text: "742 Evergreen Terrace, Apt 4B, Portland, OR 97205", at: CGPoint(x: dx1 + 126, y: dy2 - 2), font: .systemFont(ofSize: 15.5, weight: .medium), color: NSColor(hex: 0x1E293B))

    c.drawText("PHONE:", at: CGPoint(x: dx2, y: dy2), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(503) 555-0148", at: CGPoint(x: dx2 + 150, y: dy2 - 2), font: .monospacedSystemFont(ofSize: 15.5, weight: .semibold), color: NSColor(hex: 0x1E293B))

    c.drawText("DISCHARGE PHYSICIAN:", at: CGPoint(x: dx1, y: dy3), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Prescriber", fieldType: "PRESCRIBER", text: "Dr. Hannah Patel, MD", at: CGPoint(x: dx1 + 178, y: dy3 - 2), font: .systemFont(ofSize: 16, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PROCEDURE:", at: CGPoint(x: dx2, y: dy3), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawText("Right Total Knee Arthroplasty (Post-Op Day 3)", at: CGPoint(x: dx2 + 150, y: dy3 - 1), font: .systemFont(ofSize: 14.5, weight: .medium), color: NSColor(hex: 0x334155))

    // Active Discharge Medications Table
    let tableTop = demoBox.maxY + 18
    let tableRect = CGRect(x: card.minX + 26, y: tableTop, width: card.width - 52, height: 394)
    c.strokeRect(tableRect, color: NSColor(hex: 0x94A3B8), lineWidth: 1.5, radius: 6)

    // Table Header
    let thRect = CGRect(x: tableRect.minX, y: tableRect.minY, width: tableRect.width, height: 42)
    c.fillRect(thRect, color: NSColor(hex: 0x1E3A5F))
    let col1 = tableRect.minX + 16
    let col2 = tableRect.minX + 265
    let col3 = tableRect.minX + 545
    let col4 = tableRect.maxX - 156

    c.drawText("MEDICATION / STRENGTH", at: CGPoint(x: col1, y: thRect.minY + 12), font: .systemFont(ofSize: 13, weight: .bold), color: .white)
    c.drawText("ACTIVE INGREDIENT(S)", at: CGPoint(x: col2, y: thRect.minY + 12), font: .systemFont(ofSize: 13, weight: .bold), color: .white)
    c.drawText("DIRECTIONS (SIG)", at: CGPoint(x: col3, y: thRect.minY + 12), font: .systemFont(ofSize: 13, weight: .bold), color: .white)
    c.drawText("ORDER STATUS", at: CGPoint(x: col4, y: thRect.minY + 12), font: .systemFont(ofSize: 13, weight: .bold), color: .white)

    struct DischargeRow {
        let med: String
        let generic: String
        let sig: String
        let status: String
        let badgeBg: Int
        let badgeFg: Int
    }

    let rows: [DischargeRow] = [
        DischargeRow(med: "Norco 5/325 mg", generic: "Hydrocodone 5 mg /\nAcetaminophen 325 mg", sig: "Take 1 tablet by mouth every 6 hours as needed for pain (max 4/day)", status: "NEW RX", badgeBg: 0xDBEAFE, badgeFg: 0x1E40AF),
        DischargeRow(med: "Coumadin 5 mg", generic: "Warfarin Sodium 5 mg", sig: "Take 1 tablet by mouth once daily in the evening (INR goal 2.0-3.0)", status: "CONTINUE", badgeBg: 0xDCFCE7, badgeFg: 0x166534),
        DischargeRow(med: "Atorvastatin Calcium\n40 mg", generic: "Atorvastatin 40 mg\n(Generic for Lipitor)", sig: "Take 1 tablet by mouth once daily at bedtime", status: "GENERIC SUB", badgeBg: 0xFEF3C7, badgeFg: 0x92400E),
        DischargeRow(med: "Motrin IB 600 mg", generic: "Ibuprofen 600 mg\n(Prescription NSAID)", sig: "Take 1 tablet by mouth every 6 hours with food for post-op swelling", status: "NEW RX", badgeBg: 0xDBEAFE, badgeFg: 0x1E40AF)
    ]

    let rowH: CGFloat = 88
    for (idx, row) in rows.enumerated() {
        let ry = thRect.maxY + CGFloat(idx) * rowH
        if idx % 2 == 1 {
            c.fillRect(CGRect(x: tableRect.minX + 1, y: ry, width: tableRect.width - 2, height: rowH), color: NSColor(hex: 0xF8FAFC))
        }
        if idx > 0 {
            c.drawLine(from: CGPoint(x: tableRect.minX, y: ry), to: CGPoint(x: tableRect.maxX, y: ry), color: NSColor(hex: 0xCBD5E1), width: 1)
        }
        c.drawText(row.med, at: CGPoint(x: col1, y: ry + 18), font: .systemFont(ofSize: 18, weight: .bold), color: NSColor(hex: 0x0F172A), maxWidth: 235)
        c.drawText(row.generic, at: CGPoint(x: col2, y: ry + 18), font: .systemFont(ofSize: 15, weight: .medium), color: NSColor(hex: 0x334155), maxWidth: 265)
        c.drawText(row.sig, at: CGPoint(x: col3, y: ry + 18), font: .systemFont(ofSize: 15, weight: .semibold), color: NSColor(hex: 0x0F172A), maxWidth: 345)

        let badgeRect = CGRect(x: col4, y: ry + 26, width: 128, height: 32)
        c.fillRect(badgeRect, color: NSColor(hex: row.badgeBg), radius: 16)
        c.drawText(row.status, at: CGPoint(x: badgeRect.minX + 16, y: badgeRect.minY + 7), font: .systemFont(ofSize: 12.5, weight: .heavy), color: NSColor(hex: row.badgeFg))
    }

    // Bottom reconciliation callout
    let footBox = CGRect(x: card.minX + 26, y: tableRect.maxY + 14, width: card.width - 52, height: 64)
    c.fillRect(footBox, color: NSColor(hex: 0xFEF2F2), radius: 8)
    c.strokeRect(footBox, color: NSColor(hex: 0xF87171), lineWidth: 1.5, radius: 8)
    c.drawText("DISCHARGE RECONCILIATION NOTICE: Compare this list against all existing home pill bottles and OTC medications. Do not combine duplicate acetaminophen, NSAIDs, statins, or aspirin/blood thinners without pharmacist verification.", at: CGPoint(x: footBox.minX + 16, y: footBox.minY + 12), font: .systemFont(ofSize: 14, weight: .semibold), color: NSColor(hex: 0x7F1D1D), maxWidth: footBox.width - 32)

    c.drawFooterWatermark(in: card)

    let filename = "hospital-discharge-sheet.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
ST. JUDE MEMORIAL MEDICAL CENTER
POST-OPERATIVE HOSPITAL DISCHARGE MEDICATION SUMMARY
DISCHARGE DATE: 11/25/2026
PATIENT NAME: Eleanor Vance
DOB: 04/12/1949
MRN: MRN-490281
HOME ADDRESS: 742 Evergreen Terrace, Apt 4B, Portland, OR 97205
PHONE: (503) 555-0148
DISCHARGE PHYSICIAN: Dr. Hannah Patel, MD
1. Norco 5/325 mg | Hydrocodone 5 mg / Acetaminophen 325 mg | Take 1 tablet by mouth every 6 hours as needed for pain (max 4/day) | NEW RX
2. Coumadin 5 mg | Warfarin Sodium 5 mg | Take 1 tablet by mouth once daily in the evening | CONTINUE
3. Atorvastatin Calcium 40 mg | Atorvastatin 40 mg (Generic for Lipitor) | Take 1 tablet by mouth once daily at bedtime | GENERIC SUB
4. Motrin IB 600 mg | Ibuprofen 600 mg | Take 1 tablet by mouth every 6 hours with food for post-op swelling | NEW RX
"""

    return FixtureEntry(
        id: "fixture-discharge-sheet",
        title: "Post-Op Hospital Discharge Summary",
        subtitle: "4 Active Discharge Orders: Norco, Coumadin, Atorvastatin, Motrin IB",
        imageFile: filename,
        sourceType: "DISCHARGE",
        scenarioTag: "discharge-master-list",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Norco 5/325",
                genericIngredients: [
                    GenericComponent(name: "hydrocodone", strengthMg: 5),
                    GenericComponent(name: "acetaminophen", strengthMg: 325)
                ],
                sigRaw: "Take 1 tablet by mouth every 6 hours as needed for pain",
                dosesPerDay: 4,
                dailyTotalMg: 1300,
                dailyTotalsByIngredient: ["hydrocodone": 20, "acetaminophen": 1300],
                sourceType: "DISCHARGE"
            ),
            ExpectedMedicationItem(
                brandName: "Coumadin 5 mg",
                genericIngredients: [
                    GenericComponent(name: "warfarin", strengthMg: 5)
                ],
                sigRaw: "Take 1 tablet by mouth once daily in the evening",
                dosesPerDay: 1,
                dailyTotalMg: 5,
                dailyTotalsByIngredient: ["warfarin": 5],
                sourceType: "DISCHARGE"
            ),
            ExpectedMedicationItem(
                brandName: "Atorvastatin Calcium 40 mg",
                genericIngredients: [
                    GenericComponent(name: "atorvastatin", strengthMg: 40)
                ],
                sigRaw: "Take 1 tablet by mouth once daily at bedtime",
                dosesPerDay: 1,
                dailyTotalMg: 40,
                dailyTotalsByIngredient: ["atorvastatin": 40],
                sourceType: "DISCHARGE"
            ),
            ExpectedMedicationItem(
                brandName: "Motrin IB 600 mg",
                genericIngredients: [
                    GenericComponent(name: "ibuprofen", strengthMg: 600)
                ],
                sigRaw: "Take 1 tablet by mouth every 6 hours with food for post-op swelling",
                dosesPerDay: 4,
                dailyTotalMg: 2400,
                dailyTotalsByIngredient: ["ibuprofen": 2400],
                sourceType: "DISCHARGE"
            )
        ]
    )
}

// MARK: - Fixture 4: Advil 200 mg Home OTC Bottle (Conflicts with Discharge Motrin IB 600 mg)

func buildFixture4(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xE3ECF6), bottom: NSColor(hex: 0xC9D9EB))
    c.fillRect(CGRect(x: 36, y: 68, width: 56, height: 664), color: NSColor(hex: 0x0047AB), radius: 20)
    c.fillRect(CGRect(x: 1108, y: 68, width: 56, height: 664), color: NSColor(hex: 0x0047AB), radius: 20)

    let card = CGRect(x: 78, y: 48, width: 1044, height: 704)
    c.drawShadowCard(card, radius: 14)

    // Advil Royal Blue Banner
    let header = CGRect(x: card.minX, y: card.minY, width: card.width, height: 126)
    c.fillRect(header, color: NSColor(hex: 0x0047AB), radius: 14)
    c.fillRect(CGRect(x: card.minX, y: card.minY + 96, width: card.width, height: 30), color: NSColor(hex: 0x0047AB))
    c.fillRect(CGRect(x: card.minX, y: card.minY + 116, width: card.width, height: 10), color: NSColor(hex: 0xF59E0B))

    c.drawText("Advil", at: CGPoint(x: card.minX + 34, y: card.minY + 16), font: .systemFont(ofSize: 48, weight: .black), color: NSColor(hex: 0xFDE047))
    c.drawText("LIQUI-GELS", at: CGPoint(x: card.minX + 190, y: card.minY + 30), font: .systemFont(ofSize: 28, weight: .heavy), color: .white)
    c.drawText("Ibuprofen Solubilized Capsules 200 mg (NSAID)  •  Pain Reliever / Fever Reducer", at: CGPoint(x: card.minX + 34, y: card.minY + 80), font: .systemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0xDBEAFE))

    c.fillRect(CGRect(x: card.maxX - 188, y: card.minY + 22, width: 156, height: 74), color: .white, radius: 12)
    c.drawText("200 mg", at: CGPoint(x: card.maxX - 168, y: card.minY + 32), font: .systemFont(ofSize: 32, weight: .black), color: NSColor(hex: 0x0047AB))
    c.drawText("IBUPROFEN", at: CGPoint(x: card.maxX - 154, y: card.minY + 71), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))

    // Drug Facts Box
    let dfBox = CGRect(x: card.minX + 30, y: card.minY + 150, width: 600, height: 502)
    c.fillRect(dfBox, color: .white, radius: 6)
    c.strokeRect(dfBox, color: NSColor(hex: 0x111827), lineWidth: 2.5, radius: 6)

    c.drawText("Drug Facts", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 10), font: .systemFont(ofSize: 28, weight: .black), color: NSColor(hex: 0x111827))
    c.drawLine(from: CGPoint(x: dfBox.minX, y: dfBox.minY + 52), to: CGPoint(x: dfBox.maxX, y: dfBox.minY + 52), color: NSColor(hex: 0x111827), width: 6)

    c.drawText("Active ingredient (in each capsule)", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 62), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x111827))
    c.drawText("Ibuprofen 200 mg (NSAID)*", at: CGPoint(x: dfBox.minX + 18, y: dfBox.minY + 86), font: .systemFont(ofSize: 22, weight: .heavy), color: NSColor(hex: 0x1D4ED8))
    c.drawText("*nonsteroidal anti-inflammatory drug", at: CGPoint(x: dfBox.minX + 320, y: dfBox.minY + 92), font: .systemFont(ofSize: 13, weight: .medium), color: NSColor(hex: 0x475569))

    c.drawLine(from: CGPoint(x: dfBox.minX, y: dfBox.minY + 124), to: CGPoint(x: dfBox.maxX, y: dfBox.minY + 124), color: NSColor(hex: 0x111827), width: 2)

    let dirBox = CGRect(x: dfBox.minX + 16, y: dfBox.minY + 138, width: dfBox.width - 32, height: 152)
    c.fillRect(dirBox, color: NSColor(hex: 0xEFF6FF), radius: 8)
    c.strokeRect(dirBox, color: NSColor(hex: 0x2563EB), lineWidth: 1.5, radius: 8)
    c.drawText("Home Use Directions (Patient Self-Reported Routine):", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 12), font: .systemFont(ofSize: 14.5, weight: .bold), color: NSColor(hex: 0x1E40AF))
    c.drawText("TAKE 2 CAPSULES BY MOUTH EVERY 6 HOURS AS NEEDED FOR ACHES", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 38), font: .systemFont(ofSize: 22, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: dirBox.width - 28)
    c.drawText("• 8 capsules/day = 1,600 mg/day Ibuprofen (pairs with Rx Motrin IB 600 mg → 4,000 mg/day).", at: CGPoint(x: dirBox.minX + 14, y: dirBox.minY + 106), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0x1E3A8A), maxWidth: dirBox.width - 28)

    let bleedBox = CGRect(x: dfBox.minX + 16, y: dfBox.minY + 308, width: dfBox.width - 32, height: 170)
    c.fillRect(bleedBox, color: NSColor(hex: 0xFFF7ED), radius: 8)
    c.strokeRect(bleedBox, color: NSColor(hex: 0xEA580C), lineWidth: 2, radius: 8)
    c.drawText("STOMACH BLEEDING & NSAID DUPLICATION WARNING", at: CGPoint(x: bleedBox.minX + 14, y: bleedBox.minY + 12), font: .systemFont(ofSize: 15, weight: .black), color: NSColor(hex: 0x9A3412))
    c.drawText("This product contains an NSAID, which may cause severe stomach bleeding. The chance is higher if you:\n• take prescription or OTC NSAIDs (Motrin IB, aspirin, naproxen)\n• take a blood thinning drug (warfarin / Coumadin)\n• exceed FDA adult prescription ceiling of 3,200 mg/day Ibuprofen.", at: CGPoint(x: bleedBox.minX + 14, y: bleedBox.minY + 38), font: .systemFont(ofSize: 14, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: bleedBox.width - 28)

    // Right Column: Home Patient Tag Sticker
    let sticker = CGRect(x: dfBox.maxX + 26, y: card.minY + 150, width: 358, height: 422)
    c.fillRect(sticker, color: NSColor(hex: 0xF8FAFC), radius: 10)
    c.strokeRect(sticker, color: NSColor(hex: 0x2563EB), lineWidth: 2, radius: 10)
    c.fillRect(CGRect(x: sticker.minX, y: sticker.minY, width: sticker.width, height: 48), color: NSColor(hex: 0x1E3A8A), radius: 10)
    c.fillRect(CGRect(x: sticker.minX, y: sticker.minY + 28, width: sticker.width, height: 20), color: NSColor(hex: 0x1E3A8A))
    c.drawText("HOME CABINET OTC DELIVERY TAG", at: CGPoint(x: sticker.minX + 18, y: sticker.minY + 13), font: .systemFont(ofSize: 15.5, weight: .bold), color: .white)

    let sx = sticker.minX + 18
    var sy = sticker.minY + 66
    c.drawText("OTC REF#:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "OTC-772315", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 18, weight: .bold), color: NSColor(hex: 0x0F172A))

    sy += 44
    c.drawText("PATIENT:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: sx + 96, y: sy - 4), font: .systemFont(ofSize: 22, weight: .bold), color: NSColor(hex: 0x0F172A))

    sy += 46
    c.drawText("DOB:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "04/12/1949", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 18, weight: .semibold), color: NSColor(hex: 0x0F172A))

    sy += 46
    c.drawText("ADDRESS:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Home Address", fieldType: "ADDRESS", text: "742 Evergreen Terrace, Apt 4B, Portland, OR 97205", at: CGPoint(x: sx, y: sy + 20), font: .systemFont(ofSize: 14.5, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: sticker.width - 36)

    sy += 74
    c.drawText("PHONE:", at: CGPoint(x: sx, y: sy), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(503) 555-0148", at: CGPoint(x: sx + 96, y: sy - 2), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x0F172A))

    sy += 44
    c.drawBarcode(in: CGRect(x: sx, y: sy, width: sticker.width - 36, height: 58), seed: 772315)

    c.drawFooterWatermark(in: card)

    let filename = "advil-motrin-nsaid-bottle.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
ADVIL LIQUI-GELS 200 MG
Ibuprofen Solubilized Capsules 200 mg (NSAID)
Drug Facts
Active ingredient (in each capsule): Ibuprofen 200 mg (NSAID)
Directions: TAKE 2 CAPSULES BY MOUTH EVERY 6 HOURS AS NEEDED FOR ACHES
STOMACH BLEEDING & NSAID DUPLICATION WARNING: Do not combine with Motrin IB or warfarin.
HOME CABINET OTC DELIVERY TAG
OTC REF#: OTC-772315
PATIENT: Eleanor Vance
DOB: 04/12/1949
ADDRESS: 742 Evergreen Terrace, Apt 4B, Portland, OR 97205
PHONE: (503) 555-0148
"""

    return FixtureEntry(
        id: "fixture-advil-nsaid",
        title: "Advil Liqui-Gels 200 mg (Home OTC NSAID)",
        subtitle: "1,600 mg/day Ibuprofen → 4,000 mg/day w/ Discharge Motrin IB 600 mg!",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "nsaid-ibuprofen-overdose",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Advil 200 mg",
                genericIngredients: [
                    GenericComponent(name: "ibuprofen", strengthMg: 200)
                ],
                sigRaw: "Take 2 capsules by mouth every 6 hours as needed for aches",
                dosesPerDay: 8,
                dailyTotalMg: 1600,
                dailyTotalsByIngredient: ["ibuprofen": 1600],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Fixture 5: Home Cabinet Pair (Bayer Aspirin 325 mg + Lipitor 40 mg)

func buildFixture5(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xE7ECEF), bottom: NSColor(hex: 0xD3DCE3))

    c.drawText("HOME MEDICINE CABINET CAPTURE — TWO ACTIVE BOTTLES", at: CGPoint(x: 48, y: 20), font: .systemFont(ofSize: 16, weight: .heavy), color: NSColor(hex: 0x334155))

    // LEFT CARD: Bayer Aspirin 325 mg OTC Bottle
    let leftCard = CGRect(x: 42, y: 54, width: 540, height: 694)
    c.drawShadowCard(leftCard, radius: 14)

    c.fillRect(CGRect(x: leftCard.minX, y: leftCard.minY, width: leftCard.width, height: 108), color: NSColor(hex: 0x006B54), radius: 14)
    c.fillRect(CGRect(x: leftCard.minX, y: leftCard.minY + 84, width: leftCard.width, height: 24), color: NSColor(hex: 0x006B54))
    c.fillRect(CGRect(x: leftCard.minX, y: leftCard.minY + 100, width: leftCard.width, height: 8), color: NSColor(hex: 0xFACC15))

    c.drawText("GENUINE BAYER®", at: CGPoint(x: leftCard.minX + 24, y: leftCard.minY + 14), font: .systemFont(ofSize: 30, weight: .black), color: .white)
    c.drawText("ASPIRIN 325 MG", at: CGPoint(x: leftCard.minX + 24, y: leftCard.minY + 54), font: .systemFont(ofSize: 28, weight: .heavy), color: NSColor(hex: 0xFEF08A))

    // Aspirin Drug Facts & Sig
    let lx = leftCard.minX + 24
    c.drawText("Active Ingredient: Aspirin 325 mg (NSAID / Antiplatelet)", at: CGPoint(x: lx, y: leftCard.minY + 128), font: .systemFont(ofSize: 16, weight: .bold), color: NSColor(hex: 0x0F172A))

    let asaSig = CGRect(x: lx, y: leftCard.minY + 162, width: leftCard.width - 48, height: 120)
    c.fillRect(asaSig, color: NSColor(hex: 0xECFDF5), radius: 8)
    c.strokeRect(asaSig, color: NSColor(hex: 0x059669), lineWidth: 1.5, radius: 8)
    c.drawText("DIRECTIONS (DAILY HOME REGIMEN):", at: CGPoint(x: asaSig.minX + 14, y: asaSig.minY + 12), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x065F46))
    c.drawText("TAKE 1 TABLET BY MOUTH ONCE DAILY WITH BREAKFAST", at: CGPoint(x: asaSig.minX + 14, y: asaSig.minY + 38), font: .systemFont(ofSize: 21, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: asaSig.width - 28)

    // Aspirin Bleeding Warning
    let asaWarn = CGRect(x: lx, y: leftCard.minY + 300, width: leftCard.width - 48, height: 110)
    c.fillRect(asaWarn, color: NSColor(hex: 0xFEF2F2), radius: 8)
    c.strokeRect(asaWarn, color: NSColor(hex: 0xDC2626), lineWidth: 1.5, radius: 8)
    c.drawText("BLOOD THINNER WARNING", at: CGPoint(x: asaWarn.minX + 14, y: asaWarn.minY + 10), font: .systemFont(ofSize: 14, weight: .black), color: NSColor(hex: 0x991B1B))
    c.drawText("Ask a doctor or pharmacist before use if you are taking a prescription anticoagulant such as warfarin (Coumadin).", at: CGPoint(x: asaWarn.minX + 14, y: asaWarn.minY + 34), font: .systemFont(ofSize: 14, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: asaWarn.width - 28)

    // Aspirin Home Sticker (PII)
    let asaPii = CGRect(x: lx, y: leftCard.minY + 428, width: leftCard.width - 48, height: 220)
    c.fillRect(asaPii, color: NSColor(hex: 0xF8FAFC), radius: 8)
    c.strokeRect(asaPii, color: NSColor(hex: 0x94A3B8), lineWidth: 1.5, radius: 8)
    c.drawText("HOME MED-BOX PATIENT TAG", at: CGPoint(x: asaPii.minX + 14, y: asaPii.minY + 12), font: .systemFont(ofSize: 13, weight: .heavy), color: NSColor(hex: 0x334155))

    c.drawText("OTC REF#:", at: CGPoint(x: asaPii.minX + 14, y: asaPii.minY + 46), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "OTC-319804", at: CGPoint(x: asaPii.minX + 110, y: asaPii.minY + 43), font: .monospacedSystemFont(ofSize: 17, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PATIENT:", at: CGPoint(x: asaPii.minX + 14, y: asaPii.minY + 86), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: asaPii.minX + 110, y: asaPii.minY + 82), font: .systemFont(ofSize: 20, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PHONE:", at: CGPoint(x: asaPii.minX + 14, y: asaPii.minY + 126), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(503) 555-0148", at: CGPoint(x: asaPii.minX + 110, y: asaPii.minY + 124), font: .monospacedSystemFont(ofSize: 16, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawBarcode(in: CGRect(x: asaPii.minX + 14, y: asaPii.minY + 162, width: asaPii.width - 28, height: 44), seed: 319804)

    // RIGHT CARD: Lipitor 40 mg Prescription Bottle
    let rightCard = CGRect(x: 616, y: 54, width: 542, height: 694)
    c.drawShadowCard(rightCard, radius: 14)

    c.fillRect(CGRect(x: rightCard.minX, y: rightCard.minY, width: rightCard.width, height: 108), color: NSColor(hex: 0x1E3A5F), radius: 14)
    c.fillRect(CGRect(x: rightCard.minX, y: rightCard.minY + 84, width: rightCard.width, height: 24), color: NSColor(hex: 0x1E3A5F))
    c.fillRect(CGRect(x: rightCard.minX + 20, y: rightCard.minY + 24, width: 52, height: 52), color: NSColor(hex: 0xDC2626), radius: 10)
    c.drawText("Rx", at: CGPoint(x: rightCard.minX + 31, y: rightCard.minY + 34), font: .systemFont(ofSize: 26, weight: .heavy), color: .white)
    c.drawText("CASCADE VALLEY PHARMACY", at: CGPoint(x: rightCard.minX + 86, y: rightCard.minY + 24), font: .systemFont(ofSize: 22, weight: .bold), color: .white)
    c.drawText("OLD HOME REFILL BOTTLE • FILLED 09/14/2026", at: CGPoint(x: rightCard.minX + 86, y: rightCard.minY + 58), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0xCBD5E1))

    let rx = rightCard.minX + 24
    var ry = rightCard.minY + 126

    c.drawText("RX NUMBER:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "RX-6120488", at: CGPoint(x: rx + 108, y: ry - 2), font: .monospacedSystemFont(ofSize: 18, weight: .bold), color: NSColor(hex: 0x0F172A))

    ry += 40
    c.drawText("PATIENT:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Eleanor Vance", at: CGPoint(x: rx + 108, y: ry - 4), font: .systemFont(ofSize: 20, weight: .bold), color: NSColor(hex: 0x0F172A))

    ry += 42
    c.drawText("DOB:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "04/12/1949", at: CGPoint(x: rx + 108, y: ry - 2), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x0F172A))

    ry += 40
    c.drawText("ADDRESS:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Home Address", fieldType: "ADDRESS", text: "742 Evergreen Terrace, Apt 4B, Portland, OR 97205", at: CGPoint(x: rx + 108, y: ry - 2), font: .systemFont(ofSize: 14, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: rightCard.width - 156)

    ry += 56
    c.drawText("PRESCRIBER:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Prescriber", fieldType: "PRESCRIBER", text: "Dr. Arthur Lin, MD", at: CGPoint(x: rx + 108, y: ry - 2), font: .systemFont(ofSize: 16, weight: .semibold), color: NSColor(hex: 0x1E293B))

    // Lipitor Drug Box
    let lipBox = CGRect(x: rx, y: ry + 42, width: rightCard.width - 48, height: 224)
    c.fillRect(lipBox, color: NSColor(hex: 0xFEFCE8), radius: 10)
    c.strokeRect(lipBox, color: NSColor(hex: 0xCA8A04), lineWidth: 2, radius: 10)
    c.drawText("LIPITOR 40 MG TABLETS", at: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 16), font: .systemFont(ofSize: 28, weight: .heavy), color: NSColor(hex: 0x0F172A))
    c.drawText("Active Ingredient: Atorvastatin Calcium 40 mg (Brand Name)", at: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 56), font: .systemFont(ofSize: 15, weight: .semibold), color: NSColor(hex: 0x334155))
    c.drawLine(from: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 86), to: CGPoint(x: lipBox.maxX - 18, y: lipBox.minY + 86), color: NSColor(hex: 0xEAB308), width: 1.5)
    c.drawText("DIRECTIONS (SIG):", at: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 98), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x854D0E))
    c.drawText("TAKE 1 TABLET BY MOUTH ONCE DAILY AT BEDTIME", at: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 120), font: .systemFont(ofSize: 21, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: lipBox.width - 36)
    c.drawText("QTY: 90 TABLETS • REFILLS: 2 • STATIN CHOLESTEROL AGENT", at: CGPoint(x: lipBox.minX + 18, y: lipBox.minY + 186), font: .monospacedSystemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x475569))

    c.drawBarcode(in: CGRect(x: rx, y: lipBox.maxY + 16, width: rightCard.width - 48, height: 50), seed: 6120488)
    c.drawText("SYNTHETIC CLINICAL TEST FIXTURE — NO REAL PATIENT DATA", at: CGPoint(x: 42, y: 766), font: .systemFont(ofSize: 11, weight: .semibold), color: NSColor(hex: 0x64748B))

    let filename = "aspirin-lipitor-home-bottles.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
HOME MEDICINE CABINET CAPTURE — TWO ACTIVE BOTTLES
[BOTTLE 1]
GENUINE BAYER ASPIRIN 325 MG
Active Ingredient: Aspirin 325 mg (NSAID / Antiplatelet)
TAKE 1 TABLET BY MOUTH ONCE DAILY WITH BREAKFAST
BLOOD THINNER WARNING: Ask doctor before use with warfarin (Coumadin).
OTC REF#: OTC-319804
PATIENT: Eleanor Vance
PHONE: (503) 555-0148
[BOTTLE 2]
CASCADE VALLEY PHARMACY
RX NUMBER: RX-6120488
PATIENT: Eleanor Vance
DOB: 04/12/1949
ADDRESS: 742 Evergreen Terrace, Apt 4B, Portland, OR 97205
PRESCRIBER: Dr. Arthur Lin, MD
LIPITOR 40 MG TABLETS
Active Ingredient: Atorvastatin Calcium 40 mg (Brand Name)
TAKE 1 TABLET BY MOUTH ONCE DAILY AT BEDTIME
"""

    return FixtureEntry(
        id: "fixture-aspirin-lipitor",
        title: "Home Cabinet Bottles: Bayer Aspirin 325 mg & Lipitor 40 mg",
        subtitle: "Conflicts w/ Discharge Coumadin (Bleeding) & Atorvastatin (Duplicate Statin)",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "anticoagulant-statin-conflict",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Bayer Aspirin 325 mg",
                genericIngredients: [
                    GenericComponent(name: "aspirin", strengthMg: 325)
                ],
                sigRaw: "Take 1 tablet by mouth once daily with breakfast",
                dosesPerDay: 1,
                dailyTotalMg: 325,
                dailyTotalsByIngredient: ["aspirin": 325],
                sourceType: "BOTTLE"
            ),
            ExpectedMedicationItem(
                brandName: "Lipitor 40 mg",
                genericIngredients: [
                    GenericComponent(name: "atorvastatin", strengthMg: 40)
                ],
                sigRaw: "Take 1 tablet by mouth once daily at bedtime",
                dosesPerDay: 1,
                dailyTotalMg: 40,
                dailyTotalsByIngredient: ["atorvastatin": 40],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Fixture 6: Bangladesh Pharmacy Box — Napa Extend 665 mg (Paracetamol BP)

func buildFixture6(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xE6F0EC), bottom: NSColor(hex: 0xD0E2DB))

    // Blister pack / box side flanges
    c.fillRect(CGRect(x: 34, y: 68, width: 58, height: 664), color: NSColor(hex: 0x065F46), radius: 22)
    c.fillRect(CGRect(x: 1108, y: 68, width: 58, height: 664), color: NSColor(hex: 0x065F46), radius: 22)
    c.fillRect(CGRect(x: 50, y: 92, width: 14, height: 616), color: NSColor(hex: 0x34D399, alpha: 0.45), radius: 6)

    let card = CGRect(x: 78, y: 48, width: 1044, height: 704)
    c.drawShadowCard(card, radius: 14)

    // Bangladesh pharmacy dispensing banner
    let header = CGRect(x: card.minX, y: card.minY, width: card.width, height: 106)
    c.fillRect(header, color: NSColor(hex: 0x006A4E), radius: 14)
    c.fillRect(CGRect(x: card.minX, y: card.minY + 80, width: card.width, height: 26), color: NSColor(hex: 0x006A4E))

    // BD Origin Emblem
    c.fillRect(CGRect(x: card.minX + 26, y: card.minY + 20, width: 66, height: 66), color: NSColor(hex: 0xDC2626), radius: 12)
    c.drawText("BD", at: CGPoint(x: card.minX + 36, y: card.minY + 34), font: .systemFont(ofSize: 30, weight: .heavy), color: .white)

    c.drawText("LAZZ PHARMA DHAKA — RETAIL DISPENSING LABEL", at: CGPoint(x: card.minX + 112, y: card.minY + 22), font: .systemFont(ofSize: 25, weight: .bold), color: .white)
    c.drawText("Panthapath, Dhaka 1205, Bangladesh  •  Cross-Border International Travel Pack (BD)", at: CGPoint(x: card.minX + 112, y: card.minY + 62), font: .systemFont(ofSize: 15, weight: .medium), color: NSColor(hex: 0xD1FAE5))

    // Patient & Rx Metadata (Left Column)
    let leftX = card.minX + 32
    let metaY = card.minY + 128

    c.drawText("RX NUMBER:", at: CGPoint(x: leftX, y: metaY), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "RX-BD-44109", at: CGPoint(x: leftX + 112, y: metaY - 3), font: .monospacedSystemFont(ofSize: 21, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PATIENT:", at: CGPoint(x: leftX, y: metaY + 46), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Tariq Hasan", at: CGPoint(x: leftX + 112, y: metaY + 41), font: .systemFont(ofSize: 24, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("DOB:", at: CGPoint(x: leftX + 345, y: metaY + 46), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "03/18/1958", at: CGPoint(x: leftX + 398, y: metaY + 43), font: .monospacedSystemFont(ofSize: 19, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawText("PHONE:", at: CGPoint(x: leftX, y: metaY + 94), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(555) 555-0140", at: CGPoint(x: leftX + 112, y: metaY + 92), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x1E293B))

    // Right Column: Barcode & Box Origin Info
    let rightX = card.maxX - 308
    c.drawBarcode(in: CGRect(x: rightX, y: metaY - 6, width: 276, height: 62), seed: 44109)
    c.fillRect(CGRect(x: rightX, y: metaY + 66, width: 276, height: 78), color: NSColor(hex: 0xECFDF5), radius: 8)
    c.strokeRect(CGRect(x: rightX, y: metaY + 66, width: 276, height: 78), color: NSColor(hex: 0x6EE7B7), lineWidth: 1.5, radius: 8)
    c.drawText("ORIGIN: BANGLADESH (BD)", at: CGPoint(x: rightX + 14, y: metaY + 78), font: .monospacedSystemFont(ofSize: 14, weight: .bold), color: NSColor(hex: 0x065F46))
    c.drawText("WHO INN: PARACETAMOL BP", at: CGPoint(x: rightX + 14, y: metaY + 106), font: .monospacedSystemFont(ofSize: 13.5, weight: .bold), color: NSColor(hex: 0x0F172A))

    // Divider
    c.drawLine(from: CGPoint(x: leftX, y: metaY + 158), to: CGPoint(x: card.maxX - 32, y: metaY + 158), color: NSColor(hex: 0xCBD5E1), width: 1.5)

    // Drug & Sig Box
    let drugBox = CGRect(x: leftX, y: metaY + 178, width: 676, height: 290)
    c.fillRect(drugBox, color: NSColor(hex: 0xFEFCE8), radius: 10)
    c.strokeRect(drugBox, color: NSColor(hex: 0xCA8A04), lineWidth: 2, radius: 10)

    c.drawText("NAPA EXTEND 665 MG TABLETS", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 18), font: .systemFont(ofSize: 32, weight: .heavy), color: NSColor(hex: 0x0F172A))
    c.drawText("(PARACETAMOL BP 665 MG — EXTENDED RELEASE)", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 64), font: .systemFont(ofSize: 17.5, weight: .bold), color: NSColor(hex: 0x065F46))

    c.drawLine(from: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 102), to: CGPoint(x: drugBox.maxX - 22, y: drugBox.minY + 102), color: NSColor(hex: 0xEAB308), width: 1.5)

    c.drawText("DIRECTIONS:", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 116), font: .systemFont(ofSize: 13, weight: .bold), color: NSColor(hex: 0x854D0E))
    c.drawText("Take 2 tablets by mouth every 8 hours for fever or body ache", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 142), font: .systemFont(ofSize: 23, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: drugBox.width - 44)
    c.drawText("Daily Paracetamol Load: 665 mg × 6 tablets = 3,990 mg/day  •  Mfg: Beximco Pharma", at: CGPoint(x: drugBox.minX + 22, y: drugBox.minY + 236), font: .systemFont(ofSize: 14.5, weight: .semibold), color: NSColor(hex: 0x475569))

    // Right Warning Stack
    let warnX = drugBox.maxX + 22
    let redWarn = CGRect(x: warnX, y: drugBox.minY, width: 282, height: 148)
    c.fillRect(redWarn, color: NSColor(hex: 0xDC2626), radius: 10)
    c.drawText("PARACETAMOL = APAP", at: CGPoint(x: redWarn.minX + 16, y: redWarn.minY + 14), font: .systemFont(ofSize: 15, weight: .black), color: .white)
    c.drawText("Paracetamol BP is chemically identical to US Acetaminophen (Tylenol / Norco). Max 4,000 mg/day across all US & international packs.", at: CGPoint(x: redWarn.minX + 16, y: redWarn.minY + 42), font: .systemFont(ofSize: 13.5, weight: .semibold), color: .white, maxWidth: redWarn.width - 32)

    let equivBox = CGRect(x: warnX, y: redWarn.maxY + 18, width: 282, height: 124)
    c.fillRect(equivBox, color: NSColor(hex: 0xEFF6FF), radius: 10)
    c.strokeRect(equivBox, color: NSColor(hex: 0x2563EB), lineWidth: 1.5, radius: 10)
    c.drawText("CROSS-BORDER EQUIVALENTS", at: CGPoint(x: equivBox.minX + 14, y: equivBox.minY + 12), font: .systemFont(ofSize: 13, weight: .black), color: NSColor(hex: 0x1E3A8A))
    c.drawText("US: Tylenol 8 HR Arthritis 650 mg\nBD: Napa Extend 665 mg\nSG: Panadol Extend 665 mg", at: CGPoint(x: equivBox.minX + 14, y: equivBox.minY + 38), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0x1E293B), maxWidth: equivBox.width - 28)

    c.drawFooterWatermark(in: card)

    let filename = "bd-napa-extend-665.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
LAZZ PHARMA DHAKA — RETAIL DISPENSING LABEL
RX NUMBER: RX-BD-44109
Patient: Tariq Hasan
DOB: 03/18/1958
Phone: (555) 555-0140
NAPA EXTEND 665 MG TABLETS (PARACETAMOL BP 665 MG)
Directions: Take 2 tablets by mouth every 8 hours for fever or body ache
"""

    return FixtureEntry(
        id: "fixture-bd-napa-extend",
        title: "Napa Extend 665 mg (Bangladesh · Paracetamol)",
        subtitle: "Dhaka pharmacy box · 3,990 mg/day Paracetamol (≡ Tylenol) → 5,290 mg/day w/ Norco!",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "travel-bd-us-apap",
        region: "BD",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Napa Extend 665 mg",
                genericIngredients: [
                    GenericComponent(name: "acetaminophen", strengthMg: 665)
                ],
                sigRaw: "Take 2 tablets by mouth every 8 hours for fever or body ache",
                dosesPerDay: 6,
                dailyTotalMg: 3990,
                dailyTotalsByIngredient: ["acetaminophen": 3990],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Fixture 7: Singapore Travel Packs — Panadol Extra 500 mg + Cardiprin 100 mg

func buildFixture7(outputDirs: [String]) throws -> FixtureEntry {
    let c = LabelCanvas()
    c.fillGradient(CGRect(x: 0, y: 0, width: 1200, height: 800), top: NSColor(hex: 0xEEF2F6), bottom: NSColor(hex: 0xD8E1EB))

    c.drawText("SINGAPORE TRAVEL PHARMACY CAPTURE — TWO ACTIVE PACKS (SG)", at: CGPoint(x: 44, y: 20), font: .systemFont(ofSize: 16, weight: .heavy), color: NSColor(hex: 0x334155))

    // LEFT CARD: Panadol Extra 500 mg (Singapore)
    let leftCard = CGRect(x: 42, y: 54, width: 540, height: 694)
    c.drawShadowCard(leftCard, radius: 14)

    c.fillRect(CGRect(x: leftCard.minX, y: leftCard.minY, width: leftCard.width, height: 108), color: NSColor(hex: 0xB91C1C), radius: 14)
    c.fillRect(CGRect(x: leftCard.minX, y: leftCard.minY + 84, width: leftCard.width, height: 24), color: NSColor(hex: 0xB91C1C))
    c.fillRect(CGRect(x: leftCard.minX + 20, y: leftCard.minY + 24, width: 52, height: 52), color: .white, radius: 10)
    c.drawText("SG", at: CGPoint(x: leftCard.minX + 28, y: leftCard.minY + 35), font: .systemFont(ofSize: 23, weight: .black), color: NSColor(hex: 0xB91C1C))
    c.drawText("GUARDIAN PHARMACY SINGAPORE", at: CGPoint(x: leftCard.minX + 86, y: leftCard.minY + 20), font: .systemFont(ofSize: 20, weight: .bold), color: .white)
    c.drawText("PANADOL EXTRA 500 MG CAPLETS", at: CGPoint(x: leftCard.minX + 86, y: leftCard.minY + 54), font: .systemFont(ofSize: 18, weight: .heavy), color: NSColor(hex: 0xFEF08A))

    let lx = leftCard.minX + 24
    c.drawText("Active Ingredient: PARACETAMOL 500 MG (= US Acetaminophen)", at: CGPoint(x: lx, y: leftCard.minY + 126), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x0F172A))

    let panSig = CGRect(x: lx, y: leftCard.minY + 158, width: leftCard.width - 48, height: 112)
    c.fillRect(panSig, color: NSColor(hex: 0xFEFCE8), radius: 8)
    c.strokeRect(panSig, color: NSColor(hex: 0xCA8A04), lineWidth: 1.5, radius: 8)
    c.drawText("DIRECTIONS:", at: CGPoint(x: panSig.minX + 14, y: panSig.minY + 10), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x854D0E))
    c.drawText("Take 2 caplets every 6 hours for fever or headache", at: CGPoint(x: panSig.minX + 14, y: panSig.minY + 34), font: .systemFont(ofSize: 20, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: panSig.width - 28)

    let panWarn = CGRect(x: lx, y: leftCard.minY + 286, width: leftCard.width - 48, height: 92)
    c.fillRect(panWarn, color: NSColor(hex: 0xFEF2F2), radius: 8)
    c.strokeRect(panWarn, color: NSColor(hex: 0xDC2626), lineWidth: 1.5, radius: 8)
    c.drawText("PARACETAMOL OVERLAP WARNING", at: CGPoint(x: panWarn.minX + 14, y: panWarn.minY + 10), font: .systemFont(ofSize: 13.5, weight: .black), color: NSColor(hex: 0x991B1B))
    c.drawText("4,000 mg/day Paracetamol (≡ Tylenol). Exceeds liver ceiling if combined with US Norco 5/325.", at: CGPoint(x: panWarn.minX + 14, y: panWarn.minY + 34), font: .systemFont(ofSize: 13.5, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: panWarn.width - 28)

    // Left Patient Sticker (PII)
    let leftPii = CGRect(x: lx, y: leftCard.minY + 394, width: leftCard.width - 48, height: 266)
    c.fillRect(leftPii, color: NSColor(hex: 0xF8FAFC), radius: 8)
    c.strokeRect(leftPii, color: NSColor(hex: 0x94A3B8), lineWidth: 1.5, radius: 8)
    c.drawText("SINGAPORE DISPENSING STICKER — PACK 1", at: CGPoint(x: leftPii.minX + 14, y: leftPii.minY + 12), font: .systemFont(ofSize: 12.5, weight: .heavy), color: NSColor(hex: 0x334155))

    c.drawText("RX NUMBER:", at: CGPoint(x: leftPii.minX + 14, y: leftPii.minY + 46), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "RX-SG-77214", at: CGPoint(x: leftPii.minX + 114, y: leftPii.minY + 43), font: .monospacedSystemFont(ofSize: 17, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("PATIENT:", at: CGPoint(x: leftPii.minX + 14, y: leftPii.minY + 86), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Mei Lin Tan", at: CGPoint(x: leftPii.minX + 114, y: leftPii.minY + 82), font: .systemFont(ofSize: 20, weight: .bold), color: NSColor(hex: 0x0F172A))

    c.drawText("DOB:", at: CGPoint(x: leftPii.minX + 14, y: leftPii.minY + 128), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Date of Birth", fieldType: "DOB", text: "11/04/1955", at: CGPoint(x: leftPii.minX + 114, y: leftPii.minY + 125), font: .monospacedSystemFont(ofSize: 17, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawText("PHONE:", at: CGPoint(x: leftPii.minX + 14, y: leftPii.minY + 168), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Phone Number", fieldType: "PHONE", text: "(555) 555-0192", at: CGPoint(x: leftPii.minX + 114, y: leftPii.minY + 165), font: .monospacedSystemFont(ofSize: 16, weight: .semibold), color: NSColor(hex: 0x0F172A))

    c.drawBarcode(in: CGRect(x: leftPii.minX + 14, y: leftPii.minY + 206, width: leftPii.width - 28, height: 46), seed: 77214)

    // RIGHT CARD: Cardiprin 100 mg (Singapore)
    let rightCard = CGRect(x: 616, y: 54, width: 542, height: 694)
    c.drawShadowCard(rightCard, radius: 14)

    c.fillRect(CGRect(x: rightCard.minX, y: rightCard.minY, width: rightCard.width, height: 108), color: NSColor(hex: 0x1E3A8A), radius: 14)
    c.fillRect(CGRect(x: rightCard.minX, y: rightCard.minY + 84, width: rightCard.width, height: 24), color: NSColor(hex: 0x1E3A8A))
    c.fillRect(CGRect(x: rightCard.minX + 20, y: rightCard.minY + 24, width: 52, height: 52), color: NSColor(hex: 0xF59E0B), radius: 10)
    c.drawText("SG", at: CGPoint(x: rightCard.minX + 28, y: rightCard.minY + 35), font: .systemFont(ofSize: 23, weight: .black), color: .white)
    c.drawText("GUARDIAN PHARMACY SINGAPORE", at: CGPoint(x: rightCard.minX + 86, y: rightCard.minY + 20), font: .systemFont(ofSize: 20, weight: .bold), color: .white)
    c.drawText("CARDIPRIN 100 MG TABLETS • PACK 2", at: CGPoint(x: rightCard.minX + 86, y: rightCard.minY + 54), font: .systemFont(ofSize: 16, weight: .heavy), color: NSColor(hex: 0xDBEAFE))

    let rx = rightCard.minX + 24
    var ry = rightCard.minY + 128

    c.drawText("RX NUMBER:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Rx Number", fieldType: "RX_NUMBER", text: "RX-SG-77215", at: CGPoint(x: rx + 110, y: ry - 2), font: .monospacedSystemFont(ofSize: 18, weight: .bold), color: NSColor(hex: 0x0F172A))

    ry += 44
    c.drawText("PATIENT:", at: CGPoint(x: rx, y: ry), font: .systemFont(ofSize: 12, weight: .bold), color: NSColor(hex: 0x475569))
    c.drawPIIText(label: "Patient Name", fieldType: "PATIENT_NAME", text: "Mei Lin Tan", at: CGPoint(x: rx + 110, y: ry - 4), font: .systemFont(ofSize: 21, weight: .bold), color: NSColor(hex: 0x0F172A))

    // Cardiprin Drug Box
    let cardBox = CGRect(x: rx, y: ry + 48, width: rightCard.width - 48, height: 236)
    c.fillRect(cardBox, color: NSColor(hex: 0xEFF6FF), radius: 10)
    c.strokeRect(cardBox, color: NSColor(hex: 0x2563EB), lineWidth: 2, radius: 10)
    c.drawText("CARDIPRIN 100 MG TABLETS", at: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 16), font: .systemFont(ofSize: 27, weight: .heavy), color: NSColor(hex: 0x0F172A))
    c.drawText("Active Ingredient: ASPIRIN 100 MG (Acetylsalicylic Acid)", at: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 56), font: .systemFont(ofSize: 15, weight: .bold), color: NSColor(hex: 0x1E3A8A))
    c.drawLine(from: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 88), to: CGPoint(x: cardBox.maxX - 18, y: cardBox.minY + 88), color: NSColor(hex: 0x93C5FD), width: 1.5)
    c.drawText("DIRECTIONS:", at: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 100), font: .systemFont(ofSize: 12.5, weight: .bold), color: NSColor(hex: 0x1E40AF))
    c.drawText("Take 1 tablet once daily after breakfast", at: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 124), font: .systemFont(ofSize: 22, weight: .heavy), color: NSColor(hex: 0x0F172A), maxWidth: cardBox.width - 36)
    c.drawText("US Equiv: Bayer Low Dose Aspirin 81 mg  •  BD: Ecosprin 75 mg", at: CGPoint(x: cardBox.minX + 18, y: cardBox.minY + 196), font: .systemFont(ofSize: 13.5, weight: .semibold), color: NSColor(hex: 0x334155))

    // Bleeding Warning Box
    let bleedBox = CGRect(x: rx, y: cardBox.maxY + 18, width: rightCard.width - 48, height: 112)
    c.fillRect(bleedBox, color: NSColor(hex: 0xFEF2F2), radius: 8)
    c.strokeRect(bleedBox, color: NSColor(hex: 0xDC2626), lineWidth: 1.5, radius: 8)
    c.drawText("ANTICOAGULANT BLEEDING WARNING", at: CGPoint(x: bleedBox.minX + 14, y: bleedBox.minY + 12), font: .systemFont(ofSize: 14, weight: .black), color: NSColor(hex: 0x991B1B))
    c.drawText("Contains Aspirin 100 mg (Antiplatelet). Major bleeding interaction when combined with US Warfarin (Coumadin) or SG Marevan.", at: CGPoint(x: bleedBox.minX + 14, y: bleedBox.minY + 38), font: .systemFont(ofSize: 13.5, weight: .medium), color: NSColor(hex: 0x1E293B), maxWidth: bleedBox.width - 28)

    c.drawBarcode(in: CGRect(x: rx, y: bleedBox.maxY + 18, width: rightCard.width - 48, height: 50), seed: 77215)
    c.drawText("SYNTHETIC CLINICAL TEST FIXTURE — FICTIONAL PATIENT METADATA — MEDLEDGER HYBRID", at: CGPoint(x: 42, y: 766), font: .systemFont(ofSize: 11, weight: .semibold), color: NSColor(hex: 0x64748B))

    let filename = "sg-panadol-cardiprin.png"
    try c.savePNG(to: outputDirs.map { "\($0)/\(filename)" })

    let ocr = """
[BOTTLE 1]
GUARDIAN PHARMACY SINGAPORE
RX NUMBER: RX-SG-77214
Patient: Mei Lin Tan
DOB: 11/04/1955
Phone: (555) 555-0192
PANADOL EXTRA 500 MG CAPLETS (PARACETAMOL 500 MG)
Directions: Take 2 caplets every 6 hours for fever or headache
[BOTTLE 2]
GUARDIAN PHARMACY SINGAPORE
RX NUMBER: RX-SG-77215
Patient: Mei Lin Tan
CARDIPRIN 100 MG TABLETS (ASPIRIN 100 MG)
Directions: Take 1 tablet once daily after breakfast
"""

    return FixtureEntry(
        id: "fixture-sg-panadol-cardiprin",
        title: "Panadol Extra 500 mg + Cardiprin 100 mg (Singapore)",
        subtitle: "Singapore pharmacy packs · Paracetamol 4,000 mg/day + Aspirin 100 mg (Bleed risk w/ Coumadin!)",
        imageFile: filename,
        sourceType: "BOTTLE",
        scenarioTag: "travel-sg-us-overlap",
        region: "SG",
        rawOcrText: ocr,
        piiRegions: c.piiRegions,
        expectedItems: [
            ExpectedMedicationItem(
                brandName: "Panadol Extra 500 mg",
                genericIngredients: [
                    GenericComponent(name: "acetaminophen", strengthMg: 500)
                ],
                sigRaw: "Take 2 caplets every 6 hours for fever or headache",
                dosesPerDay: 8,
                dailyTotalMg: 4000,
                dailyTotalsByIngredient: ["acetaminophen": 4000],
                sourceType: "BOTTLE"
            ),
            ExpectedMedicationItem(
                brandName: "Cardiprin 100 mg",
                genericIngredients: [
                    GenericComponent(name: "aspirin", strengthMg: 100)
                ],
                sigRaw: "Take 1 tablet once daily after breakfast",
                dosesPerDay: 1,
                dailyTotalMg: 100,
                dailyTotalsByIngredient: ["aspirin": 100],
                sourceType: "BOTTLE"
            )
        ]
    )
}

// MARK: - Main Entrypoint

let rootDir = "/Users/reshadmonsur/Documents/Git/hackathon/medledger-hybrid"
let outputDirs = [
    "\(rootDir)/web/public/fixtures",
    "\(rootDir)/ios/MedLedgerHybrid/ClinicalData/Fixtures"
]

do {
    let entries = [
        try buildFixture1(outputDirs: outputDirs),
        try buildFixture2(outputDirs: outputDirs),
        try buildFixture3(outputDirs: outputDirs),
        try buildFixture4(outputDirs: outputDirs),
        try buildFixture5(outputDirs: outputDirs),
        try buildFixture6(outputDirs: outputDirs),
        try buildFixture7(outputDirs: outputDirs)
    ]

    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys, .withoutEscapingSlashes]
    let jsonData = try encoder.encode(entries)

    let sharedManifestPath = "\(rootDir)/shared/fixtures-manifest.json"
    let iosManifestPath = "\(rootDir)/ios/MedLedgerHybrid/ClinicalData/fixtures-manifest.json"
    let sharedRxNormPath = "\(rootDir)/shared/rxnorm-synonym-table.json"
    let iosRxNormPath = "\(rootDir)/ios/MedLedgerHybrid/ClinicalData/rxnorm-synonym-table.json"

    let fm = FileManager.default
    try fm.createDirectory(atPath: "\(rootDir)/shared", withIntermediateDirectories: true)
    try fm.createDirectory(atPath: "\(rootDir)/ios/MedLedgerHybrid/ClinicalData", withIntermediateDirectories: true)

    try jsonData.write(to: URL(fileURLWithPath: sharedManifestPath))
    try jsonData.write(to: URL(fileURLWithPath: iosManifestPath))

    if fm.fileExists(atPath: sharedRxNormPath) {
        if fm.fileExists(atPath: iosRxNormPath) {
            try fm.removeItem(atPath: iosRxNormPath)
        }
        try fm.copyItem(atPath: sharedRxNormPath, toPath: iosRxNormPath)
    }

    print("SUCCESS: Generated \(entries.count) fixture PNGs (1200x800) into web & iOS directories and synced manifests.")
    for e in entries {
        print("  - \(e.imageFile): \(e.piiRegions.count) PII regions, \(e.expectedItems.count) expected item(s)")
    }
} catch {
    fputs("ERROR: \(error)\n", stderr)
    exit(1)
}
