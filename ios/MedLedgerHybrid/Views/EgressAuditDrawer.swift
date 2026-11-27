import SwiftUI
import UIKit

/// Screen 3: Clinical Wire-Inspector / Egress Audit Drawer
/// Provides cryptographic SHA-256 verification, live `pii_bytes: 0` proof,
/// per-call ON_DEVICE vs IN_CLOUD wire receipts, and formatted sanitized JSON inspection.
public struct EgressAuditDrawer: View {
    @Bindable var viewModel: LedgerViewModel
    @State private var filterMode: WireFilter = .all
    @State private var copiedLogId: String?

    public enum WireFilter: String, CaseIterable, Identifiable {
        case all = "All Events"
        case onDevice = "ON_DEVICE"
        case inCloud = "IN_CLOUD"

        public var id: String { rawValue }
    }

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    private var filteredLogs: [EgressAuditLog] {
        switch filterMode {
        case .all: return viewModel.egressLogs
        case .onDevice: return viewModel.egressLogs.filter { $0.mode == .onDevice }
        case .inCloud: return viewModel.egressLogs.filter { $0.mode == .inCloud }
        }
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 16) {
                zeroPiiShieldHero
                kpiGrid
                modeFilterPicker

                if filteredLogs.isEmpty {
                    emptyAuditState
                } else {
                    LazyVStack(spacing: 12) {
                        ForEach(filteredLogs) { log in
                            WireAuditEventCard(
                                log: log,
                                isCopied: copiedLogId == log.id
                            ) {
                                UIPasteboard.general.string = "\(log.operation)\nSHA-256: \(log.payloadSha256)\n\(log.sanitizedPayloadPreview)"
                                copiedLogId = log.id
                                Task {
                                    try? await Task.sleep(for: .seconds(1.5))
                                    if copiedLogId == log.id { copiedLogId = nil }
                                }
                            }
                        }
                    }
                }
            }
            .padding(16)
        }
        .background(Color(uiColor: .systemGroupedBackground))
        .navigationTitle("Wire Egress Audit")
        .navigationBarTitleDisplayMode(.large)
    }

    // MARK: - Zero PII Invariant Shield Banner

    private var zeroPiiShieldHero: some View {
        HStack(spacing: 14) {
            ZStack {
                Circle()
                    .fill(MedTheme.verifiedEmerald.opacity(0.18))
                    .frame(width: 52, height: 52)
                Image(systemName: "checkmark.shield.fill")
                    .font(.title2)
                    .foregroundStyle(MedTheme.verifiedEmerald)
            }

            VStack(alignment: .leading, spacing: 4) {
                HStack(spacing: 6) {
                    Text("PII FIREWALL VERIFIED")
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(MedTheme.verifiedEmerald)
                    Text("pii_bytes: \(viewModel.totalPiiBytesSent)")
                        .font(.system(.caption2, design: .monospaced).bold())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(MedTheme.verifiedEmerald, in: Capsule())
                }
                Text("Zero Patient Identifiers Transmitted")
                    .font(.headline)
                Text("Every outbound cloud payload passes PIIFirewall.assertZeroPii() and is cryptographically hashed with SHA-256 before leaving this device.")
                    .font(.caption)
                    .foregroundStyle(.secondary)
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(MedTheme.verifiedEmerald.opacity(0.45), lineWidth: 1.5)
        )
    }

    // MARK: - Wire KPI Grid

    private var kpiGrid: some View {
        HStack(spacing: 10) {
            kpiCard(
                label: "PII BYTES",
                value: "\(viewModel.totalPiiBytesSent) B",
                subtitle: "Hard Invariant",
                tint: MedTheme.verifiedEmerald
            )
            kpiCard(
                label: "CLOUD BYTES",
                value: formatByteCount(viewModel.totalCloudBytesSent),
                subtitle: viewModel.airplaneMode ? "Airplane ON" : "Anonymized Only",
                tint: MedTheme.cloudIndigo
            )
            kpiCard(
                label: "HYBRID SPLIT",
                value: "\(viewModel.onDeviceCallCount) / \(viewModel.inCloudCallCount)",
                subtitle: "Local / Cloud",
                tint: MedTheme.deepTeal
            )
        }
    }

    private func kpiCard(label: String, value: String, subtitle: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(label)
                .font(.system(size: 9, weight: .bold, design: .monospaced))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.system(.title3, design: .monospaced).bold())
                .foregroundStyle(tint)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
            Text(subtitle)
                .font(.caption2)
                .foregroundStyle(.secondary)
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }

    private var modeFilterPicker: some View {
        Picker("Filter Wire Logs", selection: $filterMode) {
            ForEach(WireFilter.allCases) { option in
                Text(option.rawValue).tag(option)
            }
        }
        .pickerStyle(.segmented)
    }

    private var emptyAuditState: some View {
        VStack(spacing: 12) {
            Image(systemName: "network.badge.shield.half.filled")
                .font(.system(size: 38))
                .foregroundStyle(MedTheme.deepTeal)
            Text("No Wire Events Recorded Yet")
                .font(.headline)
            Text("Scan a medication bottle, run the Flagship Scenario, or trigger FDA Grounding to inspect live SHA-256 wire receipts and sanitized JSON payloads.")
                .font(.caption)
                .foregroundStyle(.secondary)
                .multilineTextAlignment(.center)
        }
        .padding(28)
        .frame(maxWidth: .infinity)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }

    private func formatByteCount(_ bytes: Int) -> String {
        if bytes < 1024 { return "\(bytes) B" }
        return String(format: "%.1f KB", Double(bytes) / 1024.0)
    }
}

// MARK: - Individual Wire Event Card with Formatted JSON Payload Inspector

struct WireAuditEventCard: View {
    let log: EgressAuditLog
    let isCopied: Bool
    let onCopy: () -> Void
    @State private var showPayload = true

    private var modeColor: Color {
        log.mode == .onDevice ? MedTheme.verifiedEmerald : MedTheme.cloudIndigo
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .top, spacing: 8) {
                VStack(alignment: .leading, spacing: 3) {
                    Text(log.operation)
                        .font(.system(.caption, design: .monospaced).bold())
                        .foregroundStyle(.primary)
                    HStack(spacing: 6) {
                        Text(log.platform)
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(Color.primary.opacity(0.08), in: Capsule())
                        Text(log.timestamp.formatted(date: .omitted, time: .standard))
                            .font(.system(.caption2, design: .monospaced))
                            .foregroundStyle(.secondary)
                    }
                }
                Spacer()

                HStack(spacing: 4) {
                    Image(systemName: log.mode == .onDevice ? "cpu.fill" : "icloud.fill")
                        .font(.system(size: 9))
                    Text(log.mode.displayLabel)
                        .font(.system(size: 10, weight: .bold, design: .monospaced))
                }
                .foregroundStyle(modeColor)
                .padding(.horizontal, 8)
                .padding(.vertical, 4)
                .background(modeColor.opacity(0.12), in: Capsule())
            }

            HStack(spacing: 8) {
                Label("pii_bytes: \(log.piiBytesSent)", systemImage: "lock.shield.fill")
                    .font(.system(.caption2, design: .monospaced).bold())
                    .foregroundStyle(MedTheme.verifiedEmerald)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(MedTheme.verifiedEmerald.opacity(0.12), in: RoundedRectangle(cornerRadius: 6, style: .continuous))

                Label("total_bytes: \(log.totalBytesSent) B", systemImage: "arrow.up.arrow.down")
                    .font(.system(.caption2, design: .monospaced).bold())
                    .foregroundStyle(.secondary)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 4)
                    .background(Color.primary.opacity(0.06), in: RoundedRectangle(cornerRadius: 6, style: .continuous))

                Spacer()

                Button(action: onCopy) {
                    Label(isCopied ? "Copied" : "Copy", systemImage: isCopied ? "checkmark" : "doc.on.doc")
                        .font(.caption2.bold())
                        .foregroundStyle(MedTheme.deepTeal)
                }
                .buttonStyle(.plain)
            }

            HStack(spacing: 4) {
                Text("SHA-256:")
                    .font(.system(size: 10, weight: .bold, design: .monospaced))
                    .foregroundStyle(.secondary)
                Text(log.payloadSha256)
                    .font(.system(size: 10, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
                    .truncationMode(.middle)
            }

            DisclosureGroup(isExpanded: $showPayload) {
                ScrollView(.horizontal, showsIndicators: false) {
                    Text(log.sanitizedPayloadPreview)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(Color(red: 226 / 255, green: 232 / 255, blue: 240 / 255))
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .background(MedTheme.clinicalSlate, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .padding(.top, 4)
            } label: {
                Text("Sanitized Outbound JSON Inspector")
                    .font(.caption.bold())
                    .foregroundStyle(MedTheme.deepTeal)
            }
        }
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 14, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 14, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }
}
