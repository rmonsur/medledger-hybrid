import SwiftUI
import UIKit

/// Screen 3: Calm "Dose" Privacy & Wire Audit Inspector
/// Displays SHA-256 hash-chain verification, `0 B` personal data guarantee,
/// all 3 live interactive Red-Team security checks (Prompt Injection, PHI Block, Tamper Test),
/// and collapsible per-event sanitized JSON records.
public struct EgressAuditDrawer: View {
    @Bindable var viewModel: LedgerViewModel
    @State private var filterMode: WireFilter = .all
    @State private var copiedLogId: String?

    public enum WireFilter: String, CaseIterable, Identifiable {
        case all = "All"
        case onDevice = "On-device"
        case inCloud = "Cloud"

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
            VStack(spacing: 20) {
                chainAttestationCard
                summaryRow
                redTeamChecksCard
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
            .padding(MedTheme.spaceMD)
        }
        .background(MedTheme.paper.ignoresSafeArea())
        .navigationTitle("Privacy")
        .navigationBarTitleDisplayMode(.large)
    }

    // MARK: - SHA-256 Chain & Zero-PII Attestation Card

    private var chainAttestationCard: some View {
        let verification = viewModel.auditChainVerification
        let tint: Color = verification.isValid ? MedTheme.pharmacyGreen : MedTheme.crimson

        return VStack(alignment: .leading, spacing: 12) {
            HStack(spacing: 12) {
                ZStack {
                    Circle()
                        .fill(verification.isValid ? MedTheme.softMint : MedTheme.softCrimson)
                        .frame(width: 48, height: 48)
                    Image(systemName: verification.isValid ? "checkmark.shield.fill" : "exclamationmark.shield.fill")
                        .font(.title3)
                        .foregroundStyle(tint)
                        .accessibilityHidden(true)
                }

                VStack(alignment: .leading, spacing: 3) {
                    Text(verification.isValid
                         ? "SHA-256 chain verified (\(verification.verifiedCount)/\(verification.totalCount))"
                         : "Chain tamper detected at #\(verification.brokenSequenceNumber ?? 0)")
                        .font(.headline)
                        .foregroundStyle(verification.isValid ? MedTheme.ink : MedTheme.crimson)
                    Text(verification.isValid
                         ? "0 bytes of personal data have left this device."
                         : verification.reason)
                        .font(.caption)
                        .foregroundStyle(MedTheme.secondaryInk)
                }
            }

            if viewModel.isTamperSimulationActive {
                Button {
                    withAnimation { viewModel.restoreVerifiedAuditChain() }
                } label: {
                    Text("Restore verified chain")
                        .font(.subheadline.bold())
                        .frame(maxWidth: .infinity)
                        .frame(height: 44)
                        .foregroundStyle(.white)
                        .background(MedTheme.pharmacyGreen, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
                }
            }
        }
        .padding(MedTheme.spaceMD)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(tint.opacity(0.35), lineWidth: 1.2)
        )
        .shadow(color: MedTheme.cardShadow, radius: 12, y: 4)
    }

    // MARK: - 3-Column Privacy Summary Row

    private var summaryRow: some View {
        HStack(spacing: 10) {
            summaryTile(
                title: "Personal data",
                value: "\(viewModel.totalPiiBytesSent) B",
                tint: MedTheme.pharmacyGreen
            )
            summaryTile(
                title: "Cloud sent",
                value: formatByteCount(viewModel.totalCloudBytesSent),
                tint: MedTheme.ink
            )
            summaryTile(
                title: "Local / Cloud",
                value: "\(viewModel.onDeviceCallCount) / \(viewModel.inCloudCallCount)",
                tint: MedTheme.pharmacyGreen
            )
        }
    }

    private func summaryTile(title: String, value: String, tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title)
                .font(.caption2)
                .foregroundStyle(MedTheme.secondaryInk)
                .lineLimit(1)
            Text(value)
                .font(.system(.title3, design: .monospaced).bold())
                .foregroundStyle(tint)
                .lineLimit(1)
                .minimumScaleFactor(0.75)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 6, y: 2)
    }

    // MARK: - 3 Live Security Proof Checks

    private var redTeamChecksCard: some View {
        VStack(alignment: .leading, spacing: 12) {
            VStack(alignment: .leading, spacing: 2) {
                Text("Live security checks")
                    .font(.headline)
                    .foregroundStyle(MedTheme.ink)
                Text("Verify prompt-injection defense, PHI egress block, and hash-chain tamper detection")
                    .font(.caption)
                    .foregroundStyle(MedTheme.secondaryInk)
            }

            HStack(spacing: 8) {
                securityCheckButton(
                    title: "Prompt injection",
                    icon: "exclamationmark.bubble",
                    tint: MedTheme.warningAmber
                ) {
                    Task { await viewModel.runPromptInjectionRedTeamTest() }
                }

                securityCheckButton(
                    title: "Block PHI leak",
                    icon: "hand.raised.slash",
                    tint: MedTheme.pharmacyGreen
                ) {
                    Task { await viewModel.runPhiExfiltrationBlockTest() }
                }

                securityCheckButton(
                    title: viewModel.isTamperSimulationActive ? "Restore chain" : "Test tamper",
                    icon: viewModel.isTamperSimulationActive ? "checkmark.seal" : "link.badge.plus",
                    tint: viewModel.isTamperSimulationActive ? MedTheme.pharmacyGreen : MedTheme.crimson
                ) {
                    withAnimation { viewModel.runHashChainTamperTest() }
                }
            }

            if let banner = viewModel.lastRedTeamBanner {
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: viewModel.isTamperSimulationActive ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                        .font(.caption)
                        .foregroundStyle(viewModel.isTamperSimulationActive ? MedTheme.crimson : MedTheme.pharmacyGreen)
                    Text(banner)
                        .font(.caption)
                        .foregroundStyle(MedTheme.ink)
                }
                .padding(10)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(
                    viewModel.isTamperSimulationActive ? MedTheme.softCrimson : MedTheme.softMint,
                    in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous)
                )
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 10, y: 4)
    }

    private func securityCheckButton(
        title: String,
        icon: String,
        tint: Color,
        action: @escaping () -> Void
    ) -> some View {
        Button(action: action) {
            VStack(spacing: 6) {
                Image(systemName: icon)
                    .font(.subheadline.weight(.semibold))
                    .foregroundStyle(tint)
                Text(title)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(MedTheme.ink)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.85)
            }
            .frame(maxWidth: .infinity, minHeight: 62)
            .padding(.horizontal, 6)
            .background(MedTheme.subtleSurface, in: RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: MedTheme.innerRadius, style: .continuous)
                    .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
            )
        }
        .buttonStyle(.plain)
    }

    private var modeFilterPicker: some View {
        Picker("Filter records", selection: $filterMode) {
            ForEach(WireFilter.allCases) { option in
                Text(option.rawValue).tag(option)
            }
        }
        .pickerStyle(.segmented)
    }

    private var emptyAuditState: some View {
        VStack(spacing: 10) {
            Image(systemName: "lock.shield")
                .font(.system(size: 34))
                .foregroundStyle(MedTheme.pharmacyGreen)
            Text("No activity logged yet")
                .font(.headline)
                .foregroundStyle(MedTheme.ink)
            Text("Run the demo or tap a security check above to inspect SHA-256 wire receipts.")
                .font(.caption)
                .foregroundStyle(MedTheme.secondaryInk)
                .multilineTextAlignment(.center)
        }
        .padding(28)
        .frame(maxWidth: .infinity)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.outerRadius, style: .continuous)
                .strokeBorder(MedTheme.borderSubtle, lineWidth: 1)
        )
    }

    private func formatByteCount(_ bytes: Int) -> String {
        if bytes < 1024 { return "\(bytes) B" }
        return String(format: "%.1f KB", Double(bytes) / 1024.0)
    }
}

// MARK: - Calm Hash-Chained Wire Event Card

struct WireAuditEventCard: View {
    let log: EgressAuditLog
    let isBrokenLink: Bool
    let isCopied: Bool
    let onCopy: () -> Void
    @State private var showPayload = false

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .center, spacing: 8) {
                Text("#\(log.sequenceNumber)")
                    .font(.system(.caption2, design: .monospaced).bold())
                    .foregroundStyle(.white)
                    .padding(.horizontal, 7)
                    .padding(.vertical, 3)
                    .background(isBrokenLink ? MedTheme.crimson : MedTheme.pharmacyGreen, in: Capsule())

                Text(readableOperation(log.operation))
                    .font(.subheadline.bold())
                    .foregroundStyle(isBrokenLink ? MedTheme.crimson : MedTheme.ink)
                    .lineLimit(1)

                Spacer()

                Text(log.mode == .onDevice ? "On-device" : "Cloud")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(log.mode == .onDevice ? MedTheme.pharmacyGreen : MedTheme.cloudIndigo)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(
                        log.mode == .onDevice ? MedTheme.softMint : MedTheme.cloudIndigo.opacity(0.12),
                        in: Capsule()
                    )
            }

            HStack(spacing: 10) {
                Text("Personal: \(log.piiBytesSent) B")
                    .font(.system(.caption2, design: .monospaced).weight(.semibold))
                    .foregroundStyle(MedTheme.pharmacyGreen)
                Text("Total: \(log.totalBytesSent) B")
                    .font(.system(.caption2, design: .monospaced))
                    .foregroundStyle(MedTheme.secondaryInk)
                Text("· \(log.timestamp.formatted(date: .omitted, time: .shortened))")
                    .font(.caption2)
                    .foregroundStyle(MedTheme.secondaryInk)
                Spacer()
                Button(action: onCopy) {
                    Label(isCopied ? "Copied" : "Copy", systemImage: isCopied ? "checkmark" : "doc.on.doc")
                        .font(.caption2.weight(.semibold))
                        .foregroundStyle(MedTheme.pharmacyGreen)
                        .frame(minHeight: 32)
                }
                .buttonStyle(.plain)
            }

            Text("SHA-256: \(log.payloadSha256)")
                .font(.system(size: 10, design: .monospaced))
                .foregroundStyle(isBrokenLink ? MedTheme.crimson : MedTheme.secondaryInk)
                .lineLimit(1)
                .truncationMode(.middle)

            DisclosureGroup(isExpanded: $showPayload) {
                ScrollView(.horizontal, showsIndicators: false) {
                    Text(log.sanitizedPayloadJson)
                        .font(.system(size: 11, design: .monospaced))
                        .foregroundStyle(MedTheme.ink)
                        .padding(10)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                .background(MedTheme.subtleSurface, in: RoundedRectangle(cornerRadius: 10, style: .continuous))
                .padding(.top, 4)
            } label: {
                Text("Inspect sanitized payload")
                    .font(.caption.weight(.semibold))
                    .foregroundStyle(MedTheme.pharmacyGreen)
            }
        }
        .padding(MedTheme.spaceMD)
        .background(MedTheme.cardBackground, in: RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous))
        .overlay(
            RoundedRectangle(cornerRadius: MedTheme.cardRadius, style: .continuous)
                .strokeBorder(isBrokenLink ? MedTheme.crimson : MedTheme.borderSubtle, lineWidth: isBrokenLink ? 1.5 : 1)
        )
        .shadow(color: MedTheme.cardShadow, radius: 6, y: 2)
    }

    private func readableOperation(_ raw: String) -> String {
        raw.replacingOccurrences(of: "_", with: " ").capitalized
    }
}
