#!/usr/bin/env swift
import CoreGraphics
import Foundation
import ImageIO
import Vision

/// MedLedger Hybrid — Real Apple Vision OCR Batch Runner (macOS / iOS Parity)
/// Executes the EXACT same `VNRecognizeTextRequest` neural OCR engine and Fast Bilingual
/// Auto-Fallback used in `ios/MedLedgerHybrid/Core/PIIFirewall.swift` across real photographs
/// of bottles, cartons, blister strips, cold sachets, pharmacy shelves, and loose-pill holdouts.
///
/// Key production hardening discovered via real packaging stress testing:
///   1. EXIF orientation (`kCGImagePropertyOrientation`) is read and passed to `VNImageRequestHandler`
///      so rotated smartphone captures of blister strips & bottles decode upright.
///   2. `automaticallyDetectsLanguage` is disabled to prevent 30–65 s macOS/iOS MobileAsset stalls
///      on Nordic/Slavic labels; instead Pass 1 runs fast Latin/EU (`~150 ms`) and automatically
///      triggers Pass 2 (`zh-Hans`, `zh-Hant`, `en-US`, `~220 ms`) when confidence < 0.60, symbol
///      noise is high, or CJK jurisdiction (`CN`) is scanned.
///
/// Usage:
///   swiftc -O tests/ocr-pipeline/vision-ocr-runner.swift -o /tmp/medledger-vision-ocr
///   /tmp/medledger-vision-ocr <manifest-in.json> <ocr-out.json>

struct InputImageSpec: Codable {
    let id: String
    let localPath: String
    let jurisdiction: String
    let formFactor: String
}

struct OcrResultRecord: Codable {
    let id: String
    let ok: Bool
    let error: String?
    let passUsed: String
    let lineCount: Int
    let readableChars: Int
    let avgConfidence: Double
    let latencyMs: Int
    let rawText: String
    let imageWidth: Int
    let imageHeight: Int
}

let latinLanguages = ["en-US", "fr-FR", "de-DE", "es-ES", "it-IT"]
let cjkLanguages = ["zh-Hans", "zh-Hant", "en-US"]

func readExifOrientation(from src: CGImageSource) -> CGImagePropertyOrientation {
    guard let props = CGImageSourceCopyPropertiesAtIndex(src, 0, nil) as? [CFString: Any],
          let raw = props[kCGImagePropertyOrientation] as? UInt32,
          let orient = CGImagePropertyOrientation(rawValue: raw) else {
        return .up
    }
    return orient
}

func runPass(
    cgImage: CGImage,
    orientation: CGImagePropertyOrientation,
    languages: [String]
) -> (lines: [String], avgConf: Double, error: String?) {
    var recognizedLines: [String] = []
    var confidences: [Float] = []
    var requestError: Error?

    let request = VNRecognizeTextRequest { req, err in
        if let err {
            requestError = err
            return
        }
        guard let observations = req.results as? [VNRecognizedTextObservation] else { return }
        for obs in observations {
            if let top = obs.topCandidates(1).first {
                let text = top.string.trimmingCharacters(in: .whitespacesAndNewlines)
                if !text.isEmpty {
                    recognizedLines.append(text)
                    confidences.append(top.confidence)
                }
            }
        }
    }
    request.recognitionLevel = .accurate
    request.usesLanguageCorrection = true
    request.automaticallyDetectsLanguage = false
    request.recognitionLanguages = languages

    let handler = VNImageRequestHandler(cgImage: cgImage, orientation: orientation, options: [:])
    do {
        try handler.perform([request])
    } catch {
        return ([], 0, error.localizedDescription)
    }
    if let err = requestError {
        return ([], 0, err.localizedDescription)
    }

    let avg = confidences.isEmpty ? 0.0 : Double(confidences.reduce(0, +)) / Double(confidences.count)
    return (recognizedLines, avg, nil)
}

func countCjkScalars(_ text: String) -> Int {
    text.unicodeScalars.filter { (0x4E00...0x9FFF).contains($0.value) }.count
}

func runVisionOcr(on path: String, jurisdiction: String) -> (
    ok: Bool,
    error: String?,
    passUsed: String,
    lines: [String],
    avgConf: Double,
    width: Int,
    height: Int
) {
    let url = URL(fileURLWithPath: path)
    guard let src = CGImageSourceCreateWithURL(url as CFURL, nil),
          let cgImage = CGImageSourceCreateImageAtIndex(src, 0, nil) else {
        return (false, "Could not decode image", "NONE", [], 0, 0, 0)
    }
    let orientation = readExifOrientation(from: src)

    let latin = runPass(cgImage: cgImage, orientation: orientation, languages: latinLanguages)
    if let err = latin.error {
        return (false, err, "LATIN", [], 0, cgImage.width, cgImage.height)
    }

    let latinJoined = latin.lines.joined(separator: " ")
    let garbledSymbols = latinJoined.filter { "*#[]^~".contains($0) }.count
    let shouldTryCjk = jurisdiction.uppercased() == "CN"
        || (latin.lines.count >= 4 && (latin.avgConf < 0.60 || garbledSymbols >= 4))

    if shouldTryCjk {
        let cjk = runPass(cgImage: cgImage, orientation: orientation, languages: cjkLanguages)
        if cjk.error == nil {
            let cjkText = cjk.lines.joined(separator: "\n")
            if countCjkScalars(cjkText) >= 4 {
                // Merge unique crisp lines from CJK pass + Latin pass so bilingual CN/EN cartons preserve both scripts
                var seen = Set<String>()
                var merged: [String] = []
                for line in cjk.lines + latin.lines {
                    let key = line.lowercased()
                    if seen.insert(key).inserted {
                        merged.append(line)
                    }
                }
                return (true, nil, "BILINGUAL_CJK_LATIN", merged, max(cjk.avgConf, latin.avgConf), cgImage.width, cgImage.height)
            }
        }
    }

    return (true, nil, "LATIN_EU", latin.lines, latin.avgConf, cgImage.width, cgImage.height)
}

func readableCharCount(_ text: String) -> Int {
    text.unicodeScalars.filter { CharacterSet.alphanumerics.contains($0) }.count
}

let args = CommandLine.arguments
guard args.count >= 3 else {
    fputs("Usage: vision-ocr-runner <manifest-in.json> <ocr-out.json>\n", stderr)
    exit(1)
}

let inUrl = URL(fileURLWithPath: args[1])
let outUrl = URL(fileURLWithPath: args[2])

do {
    let data = try Data(contentsOf: inUrl)
    let specs = try JSONDecoder().decode([InputImageSpec].self, from: data)
    var results: [OcrResultRecord] = []

    for (idx, spec) in specs.enumerated() {
        let start = CFAbsoluteTimeGetCurrent()
        let res = autoreleasepool { runVisionOcr(on: spec.localPath, jurisdiction: spec.jurisdiction) }
        let elapsedMs = Int(((CFAbsoluteTimeGetCurrent() - start) * 1000.0).rounded())
        let joined = res.lines.joined(separator: "\n")
        if (idx + 1) % 15 == 0 || idx + 1 == specs.count || res.passUsed == "BILINGUAL_CJK_LATIN" {
            fputs("[VisionOCR] \(idx + 1)/\(specs.count) \(spec.id) [\(res.passUsed)] -> \(res.lines.count)L (\(elapsedMs)ms)\n", stderr)
            fflush(stderr)
        }
        results.append(
            OcrResultRecord(
                id: spec.id,
                ok: res.ok,
                error: res.error,
                passUsed: res.passUsed,
                lineCount: res.lines.count,
                readableChars: readableCharCount(joined),
                avgConfidence: (res.avgConf * 1000).rounded() / 1000,
                latencyMs: elapsedMs,
                rawText: joined,
                imageWidth: res.width,
                imageHeight: res.height
            )
        )
    }

    let encoder = JSONEncoder()
    encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
    let outData = try encoder.encode(results)
    try outData.write(to: outUrl)
    print("VISION_OCR_DONE count=\(results.count)")
} catch {
    fputs("ERROR: \(error.localizedDescription)\n", stderr)
    exit(1)
}
