import SwiftUI
import UIKit

/// Screen 3: Clinical Wire-Inspector / Tamper-Evident SHA-256 Egress Audit Drawer
/// Displays live `SHA-256 Chain Verified (N/N)` attestation, 3 Live Red-Team Proof triggers
/// (Prompt Injection Evidence, PHI Exfiltration Block, Hash-Chain Tamper Test),
/// `pii_bytes: 0` verification, and per-event formatted sanitized JSON inspection.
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
                hashChainAttestationHero
                redTeamProofDeck
                kpiGrid
                modeFilterPicker

                if filteredLogs.isEmpty {
                    emptyAuditState
                } else {
                    LazyVStack(spacing: 12) {
                        ForEach(filteredLogs) { log in
                            WireAuditEventCard(
                                log: log,
                                isBrokenLink: viewModel.auditChainVerification.brokenSequenceNumber == log.sequenceNumber,
                                isCopied: copiedLogId == log.id
                            ) {
                                UIPasteboard.general.string = "SEQ #\(log.sequenceNumber) | \(log.operation)\nPREV: \(log.previousHash)\nSHA-256: \(log.payloadSha256)\n\(log.sanitizedPayloadJson)"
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

    // MARK: - SHA-256 Hash-Chain & Zero-PII Attestation Hero

    private var hashChainAttestationHero: some View {
        let verification = viewModel.auditChainVerification
        let tint: Color = verification.isValid ? MedTheme.verifiedEmerald : MedTheme.criticalCoral

        return VStack(alignment: .leading, spacing: 10) {
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(tint.opacity(0.18))
                        .frame(width: 50, height: 50)
                    Image(systemName: verification.isValid ? "checkmark.shield.fill" : "exclamationmark.shield.fill")
                        .font(.title2)
                        .foregroundStyle(tint)
                }

                VStack(alignment: .leading, spacing: 4) {
                    HStack(spacing: 6) {
                        Text(verification.isValid
                             ? "SHA-256 Chain Verified (\(verification.verifiedCount)/\(verification.totalCount))"
                             : "TAMPER DETECTED @ SEQ #\(verification.brokenSequenceNumber ?? 0)")
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(.white)
                            .padding(.horizontal, 8)
                            .padding(.vertical, 3)
                            .background(tint, in: Capsule())

                        Text("pii_bytes: \(viewModel.totalPiiBytesSent)")
                            .font(.system(.caption2, design: .monospaced).bold())
                            .foregroundStyle(MedTheme.verifiedEmerald)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(MedTheme.verifiedEmerald.opacity(0.14), in: Capsule())
                    }
                    Text(verification.isValid ? "Zero Patient Identifiers Transmitted" : "Cryptographic Chain Integrity Breach")
                        .font(.headline)
                        .foregroundStyle(verification.isValid ? .primary : MedTheme.criticalCoral)
                    Text(verification.reason)
                        .font(.caption)
                        .foregroundStyle(.secondary)
                }
            }

            if viewModel.isTamperSimulationActive {
                Button {
                    withAnimation { viewModel.restoreVerifiedAuditChain() }
                } label: {
                    Label("Restore Verified SHA-256 Chain", systemImage: "arrow.counterclockwise.circle.fill")
                        .font(.caption.bold())
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 9)
                        .foregroundStyle(.white)
                        .background(MedTheme.verifiedEmerald, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                }
            }
        }
        .padding(14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(tint.opacity(0.55), lineWidth: 1.5)
        )
    }

    // MARK: - 3 Live Adversarial Red-Team Proof Triggers

    private var redTeamProofDeck: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                Label("Live Red-Team Security Proofs", systemImage: "bolt.shield.fill")
                    .font(.subheadline.bold())
                Spacer()
                Text("INTERACTIVE VERIFICATION")
                    .font(.system(size: 9, weight: .bold, design: .monospaced))
                    .foregroundStyle(MedTheme.deepTeal)
            }

            HStack(spacing: 8) {
                redTeamButton(
                    title: "Prompt Injection",
                    subtitle: "Gatekeeper",
                    icon: "exclamationmark.bubble.fill",
                    tint: MedTheme.warningAmber
                ) {
                    Task { await viewModel.runPromptInjectionRedTeamTest() }
                }

                redTeamButton(
                    title: "PHI Exfil Block",
                    subtitle: "assertZeroPii",
                    icon: "hand.raised.shield.fill",
                    tint: MedTheme.deepTeal
                ) {
                    Task { await viewModel.runPhiExfiltrationBlockTest() }
                }

                redTeamButton(
                    title: viewModel.isTamperSimulationActive ? "Restore Chain" : "Tamper Chain",
                    subtitle: "SHA-256",
                    icon: viewModel.isTamperSimulationActive ? "checkmark.seal.fill" : "link.badge.plus",
                    tint: viewModel.isTamperSimulationActive ? MedTheme.verifiedEmerald : MedTheme.criticalCoral
                ) {
                    withAnimation { viewModel.runHashChainTamperTest() }
                }
            }

            if let banner = viewModel.lastRedTeamBanner {
                HStack(alignment: .top, spacing: 6) {
                    Image(systemName: viewModel.isTamperSimulationActive ? "exclamationmark.triangle.fill" : "checkmark.seal.fill")
                        .font(.caption)
                        .foregroundStyle(viewModel.isTamperSimulationActive ? MedTheme.criticalCoral : MedTheme.verifiedEmerald)
                    Text(banner)
                        .font(.system(.caption2, design: .monospaced))
                        .foregroundStyle(.primary)
                }
                .padding(9)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    (viewModel.isTamperSimulationActive ? MedTheme.criticalCoral : MedTheme.verifiedEmerald).opacity(0.1),
                    in: RoundedRectangle(cornerRadius: 8, style: .continuous)
                )
            }
        }
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: 16, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: 16, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }

    private func redTeamButton(
        title: String,
        subtitle: String,
        icon: String,
        tint: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 4) {
                Image(systemName: icon)
                    .font(.subheadline)
                    .foregroundStyle(tint)
                Text(title)
                    .font(.caption2.bold())
                    .foregroundStyle(.primary)
                    .lineLimit(1)
                    .minimumScaleFactor(0.8)
                Text(subtitle)
                    .font(.system(size: 9, design: .monospaced))
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 10)
            .padding(.horizontal, 6)
            .background(tint.opacity(0.1), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: 10, style: .continuous)
                    .strokeBorder(tint.opacity(0.35), lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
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
            Text("Run the Flagship Scenario or tap any Live Red-Team Proof above to inspect hash-chained SHA-256 wire receipts and sanitized outbound JSON.")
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

// MARK: - Individual Hash-Chained Wire Event Card

struct WireAuditEventCard: View {
    let log: EgressAuditLog
    let isBrokenLink: Bool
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
                    HStack(spacing: 6) {
                        Text("SEQ #\(log.sequenceNumber)")
                            .font(.system(size: 9, weight: .bold, design: .monospaced))
                            .foregroundStyle(.white)
                            .padding(.horizontal, 6)
                            .padding(.vertical, 2)
                            .background(isBrokenLink ? MedTheme.criticalCoral : MedTheme.clinicalSlate, in: RoundedRectangle(cornerRadius: 4, style: .continuous))
                        Text(log.operation)
                            .font(.system(.caption, design: .monospaced).bold())
                            .foregroundStyle(isBrokenLink ? MedTheme.criticalCoral : .primary)
                            .lineLimit(1)
                    }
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

            VStack(alignment: .leading, spacing: 2) {
                HStack(spacing: 4) {
                    Text("PREV:")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .foregroundStyle(.secondary)
                    Text(log.previousHash)
                        .font(.system(size: 9, design: .monospaced))
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
                HStack(spacing: 4) {
                    Text("HASH:")
                        .font(.system(size: 9, weight: .bold, design: .monospaced))
                        .foregroundStyle(isBrokenLink ? MedTheme.criticalCoral : MedTheme.deepTeal)
                    Text(log.payloadSha256)
                        .font(.system(size: 9, design: .monospaced))
                        .foregroundStyle(isBrokenLink ? MedTheme.criticalCoral : .secondary)
                        .lineLimit(1)
                        .truncationMode(.middle)
                }
            }

            DisclosureGroup(isExpanded: $showPayload) {
                ScrollView(.horizontal, showsIndicators: false) {
                    Text(log.sanitizedPayloadJson)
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
                .strokeBorder(isBrokenLink ? MedTheme.criticalCoral : MedTheme.borderSubtle, lineWidth: isBrokenLink ? 2 : 1)
        )
    }
}
