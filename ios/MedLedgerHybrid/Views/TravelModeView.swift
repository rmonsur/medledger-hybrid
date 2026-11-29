import SwiftUI

/// Screen 3: Cross-Border Travel Medication Reconciliation (`US 🇺🇸 · Bangladesh 🇧🇩 · Singapore 🇸🇬`)
/// Combines SwiftPieces `GlassSegments`, `MotionCard`, `ElasticButton`, `Odometer`, and `GlassSurface`
/// in our calm adaptive "Dose" palette for < 1 ms offline international brand equivalence & overlap detection.
public struct TravelModeView: View {
    @Bindable var viewModel: LedgerViewModel
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @FocusState private var searchFocused: Bool

    public init(viewModel: LedgerViewModel) {
        self.viewModel = viewModel
    }

    private var lookupResults: [InternationalBrandLookupResult] {
        viewModel.searchOfflineInternationalBrands(
            viewModel.travelSearchQuery,
            country: viewModel.selectedTravelCountry
        )
    }

    private var activeBleedingAlert: ReconciliationAlert? {
        viewModel.alerts.first(where: { $0.deterministicRuleId == "RULE_DDI_WARFARIN_ASPIRIN" })
    }

    public var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                countrySelectorHeader
                scenarioActionCard

                if !viewModel.medications.isEmpty {
                    liveCrossBorderResultCard
                }

                offlineBrandFinderSection
            }
            .padding(DoseTheme.spaceMD)
        }
        .background(DoseTheme.paper.ignoresSafeArea())
        .navigationTitle("Travel")
        .navigationBarTitleDisplayMode(.large)
        .onChange(of: viewModel.selectedTravelCountry) { _, _ in
            DoseHaptics.selection()
        }
    }

    // MARK: - 7-Jurisdiction Compact Scrollable Selector (Fits 375pt iPhone SE cleanly)

    private var countrySelectorHeader: some View {
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 3) {
                Text("Compare foreign pharmacy packs offline")
                    .font(.headline)
                    .foregroundStyle(DoseTheme.ink)
                Text("Resolves WHO INN generic names across 7 jurisdictions (US, IN, UK, EU, CN, BD & SG) in under 1 ms with 0 B network egress.")
                    .font(.caption)
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .fixedSize(horizontal: false, vertical: true)
            }

            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(TravelCountry.allCases) { country in
                        let isSelected = viewModel.selectedTravelCountry == country
                        Button {
                            withAnimation(reduceMotion ? nil : .spring(response: 0.3, dampingFraction: 0.85)) {
                                viewModel.selectedTravelCountry = country
                            }
                        } label: {
                            Text(country.segmentLabel)
                                .font(.caption.weight(.bold))
                                .foregroundStyle(isSelected ? .white : DoseTheme.ink)
                                .padding(.horizontal, 12)
                                .frame(height: 36)
                                .background(
                                    isSelected ? DoseTheme.accentSolid : DoseTheme.surface,
                                    in: Capsule()
                                )
                                .overlay(
                                    Capsule()
                                        .strokeBorder(
                                            isSelected ? DoseTheme.accentSolid : DoseTheme.borderSubtle,
                                            lineWidth: 1
                                        )
                                )
                        }
                        .buttonStyle(.elastic)
                        .accessibilityLabel(country.countryName)
                        .accessibilityAddTraits(isSelected ? .isSelected : [])
                    }
                }
                .padding(.vertical, 2)
            }
        }
    }

    // MARK: - Selected Country Overlap Scenario Card (MotionCard + ElasticButton)

    private var scenarioActionCard: some View {
        let country = viewModel.selectedTravelCountry
        return MotionCard(
            maxAngle: reduceMotion ? 0 : 4,
            cornerRadius: DoseTheme.outerRadius,
            attitude: .zero,
            style: .init(
                fill: DoseTheme.surface,
                foreground: DoseTheme.ink,
                sheen: reduceMotion ? 0 : 0.14,
                shadowOpacity: 0.08,
                pressScale: reduceMotion ? 1.0 : 0.99
            )
        ) {
            VStack(alignment: .leading, spacing: 14) {
                HStack(alignment: .center) {
                    Label("\(country.countryName) ↔ U.S. check", systemImage: "globe.asia.australia.fill")
                        .font(.caption.weight(.bold))
                        .foregroundStyle(DoseTheme.accent)
                        .padding(.horizontal, 10)
                        .padding(.vertical, 5)
                        .background(DoseTheme.softMint, in: Capsule())

                    Spacer()

                    Text("Offline RxNorm")
                        .font(.system(.caption2, design: .monospaced).weight(.semibold))
                        .foregroundStyle(DoseTheme.secondaryInk)
                }

                VStack(alignment: .leading, spacing: 5) {
                    Text(country.scenarioHeadline)
                        .font(.headline)
                        .foregroundStyle(DoseTheme.ink)
                        .fixedSize(horizontal: false, vertical: true)

                    Text(country.scenarioDetail)
                        .font(.caption.weight(.regular))
                        .foregroundStyle(DoseTheme.secondaryInk)
                        .fixedSize(horizontal: false, vertical: true)
                }

                Button {
                    Task {
                        await viewModel.runTravelDemo(country: country, openLedger: false)
                    }
                } label: {
                    HStack(spacing: 8) {
                        if viewModel.isScanning {
                            ProgressView().tint(.white)
                        } else {
                            Image(systemName: "play.fill")
                                .font(.caption.bold())
                        }
                        Text(country.runButtonTitle)
                    }
                    .frame(maxWidth: .infinity)
                }
                .buttonStyle(.elastic(DosePiecesStyle.primaryButton))
                .disabled(viewModel.isScanning)
            }
            .padding(18)
            .overlay(
                RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                    .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
            )
        }
    }

    // MARK: - Live Cross-Border Result Card (GlassSurface + Odometer + Hold CTA)

    private var liveCrossBorderResultCard: some View {
        let current = viewModel.cumulativeAcetaminophenMg
        let ceiling = max(1, viewModel.acetaminophenCeilingMg)
        let isExceeded = current > ceiling
        let accentColor: Color = isExceeded ? DoseTheme.danger : DoseTheme.accent

        return VStack(alignment: .leading, spacing: 14) {
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 8) {
                Text("Cross-border daily check")
                    .font(.headline)
                    .foregroundStyle(DoseTheme.ink)
                Spacer()
                DoseStatusPill(
                    isExceeded ? "Over limit" : "Safe",
                    systemImage: isExceeded ? "exclamationmark.octagon.fill" : "checkmark.circle.fill",
                    tone: isExceeded ? .danger : .safe
                )
            }

            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .firstTextBaseline, spacing: 6) {
                Odometer(
                    value: current,
                    showsDelta: true,
                    ticksOnSettle: true,
                    style: DosePiecesStyle.odometer
                )
                .font(.system(size: 34, weight: .bold, design: .rounded))
                .foregroundStyle(current == 0 ? DoseTheme.secondaryInk : accentColor)

                Text("/ \(Int(ceiling).formatted()) mg acetaminophen")
                    .font(.subheadline.weight(.medium))
                    .monospacedDigit()
                    .foregroundStyle(DoseTheme.secondaryInk)
                Spacer()
            }

            if let summary = viewModel.lastTravelSummary {
                Text(summary)
                    .font(.caption)
                    .foregroundStyle(isExceeded ? DoseTheme.danger : DoseTheme.secondaryInk)
                    .fixedSize(horizontal: false, vertical: true)
            }

            if let bleed = activeBleedingAlert {
                HStack(alignment: .top, spacing: 8) {
                    Image(systemName: "exclamationmark.octagon.fill")
                        .font(.subheadline)
                        .foregroundStyle(DoseTheme.danger)
                    VStack(alignment: .leading, spacing: 2) {
                        Text("Major bleeding interaction detected")
                            .font(.caption.bold())
                            .foregroundStyle(DoseTheme.danger)
                        Text(bleed.description)
                            .font(.caption2)
                            .foregroundStyle(DoseTheme.ink)
                            .fixedSize(horizontal: false, vertical: true)
                    }
                }
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(DoseTheme.softCrimson, in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
            }

            // Quiet inline equivalence rows for active international items
            VStack(alignment: .leading, spacing: 6) {
                ForEach(viewModel.medications) { item in
                    HStack(spacing: 8) {
                        Text((item.originRegion ?? "US").uppercased())
                            .font(.system(size: 10, weight: .bold, design: .monospaced))
                            .foregroundStyle(item.isInternationalOrigin ? .white : DoseTheme.accent)
                            .padding(.horizontal, 7)
                            .padding(.vertical, 3)
                            .background(item.isInternationalOrigin ? DoseTheme.accentSolid : DoseTheme.softMint, in: Capsule())

                        Text(item.brandName)
                            .font(.caption.weight(.semibold))
                            .foregroundStyle(item.held ? DoseTheme.secondaryInk : DoseTheme.ink)
                            .strikethrough(item.held)
                            .lineLimit(1)

                        Spacer()

                        if let inn = item.whoInnName {
                            Text(inn.capitalized)
                                .font(.caption2)
                                .foregroundStyle(DoseTheme.secondaryInk)
                        }
                    }
                }
            }

            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .center, spacing: 10) {
                if isExceeded {
                    Button {
                        withAnimation(reduceMotion ? nil : .spring(response: 0.4, dampingFraction: 0.8)) {
                            viewModel.togglePrimaryConflictingHomeBottleHeld(ingredient: "acetaminophen")
                        }
                    } label: {
                        Label(viewModel.holdButtonTitle(for: "acetaminophen"), systemImage: "pause.circle.fill")
                            .lineLimit(1)
                            .minimumScaleFactor(0.82)
                            .frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.elastic(DosePiecesStyle.dangerButton))
                }

                Button {
                    viewModel.selectedTab = .ledger
                } label: {
                    Label("Open ledger", systemImage: "checklist")
                        .lineLimit(1)
                        .minimumScaleFactor(0.85)
                        .frame(maxWidth: .infinity)
                }
                .buttonStyle(.elastic(isExceeded ? DosePiecesStyle.softEmeraldButton : DosePiecesStyle.primaryButton))
            }
        }
        .padding(18)
        .glassSurface(.rect(cornerRadius: DoseTheme.outerRadius), style: DosePiecesStyle.glassCard)
        .overlay(
            RoundedRectangle(cornerRadius: DoseTheme.outerRadius, style: .continuous)
                .strokeBorder(isExceeded ? DoseTheme.danger.opacity(0.45) : DoseTheme.borderSubtle, lineWidth: isExceeded ? 1.5 : 1)
        )
    }

    // MARK: - Offline Brand Equivalent Finder (< 1 ms)

    private var offlineBrandFinderSection: some View {
        let matches = lookupResults

        return VStack(alignment: .leading, spacing: 12) {
            HStack {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Brand equivalent finder")
                        .font(.headline)
                        .foregroundStyle(DoseTheme.ink)
                    Text("Instant offline lookup across 7 jurisdictions (US · IN · UK · EU · CN · BD · SG)")
                        .font(.caption)
                        .foregroundStyle(DoseTheme.secondaryInk)
                }
                Spacer()
                if let first = matches.first {
                    Text("\(first.lookupTimeMicros) µs")
                        .font(.system(.caption2, design: .monospaced).weight(.semibold))
                        .foregroundStyle(DoseTheme.accent)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 3)
                        .background(DoseTheme.softMint, in: Capsule())
                }
            }

            // Clean search box
            HStack(spacing: 10) {
                Image(systemName: "magnifyingglass")
                    .font(.subheadline)
                    .foregroundStyle(DoseTheme.secondaryInk)
                TextField(
                    "Search Dolo, Co-codamol, Doliprane, 泰诺, Napa, Panadol…",
                    text: $viewModel.travelSearchQuery
                )
                .textInputAutocapitalization(.never)
                .autocorrectionDisabled()
                .focused($searchFocused)
                .foregroundStyle(DoseTheme.ink)
                .font(.subheadline)

                if !viewModel.travelSearchQuery.isEmpty {
                    Button {
                        viewModel.travelSearchQuery = ""
                    } label: {
                        Image(systemName: "xmark.circle.fill")
                            .foregroundStyle(DoseTheme.secondaryInk)
                            .frame(width: 32, height: 32)
                    }
                    .buttonStyle(.plain)
                    .accessibilityLabel("Clear search")
                }
            }
            .padding(.horizontal, 14)
            .frame(minHeight: 46)
            .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous))
            .overlay(
                RoundedRectangle(cornerRadius: DoseTheme.innerRadius, style: .continuous)
                    .strokeBorder(searchFocused ? DoseTheme.accent : DoseTheme.borderSubtle, lineWidth: searchFocused ? 1.5 : 1)
            )

            // Quick tap chips for the active region
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    ForEach(viewModel.selectedTravelCountry.quickSearchSuggestions, id: \.self) { term in
                        let isSelected = viewModel.travelSearchQuery.caseInsensitiveCompare(term) == .orderedSame
                        Button {
                            viewModel.travelSearchQuery = isSelected ? "" : term
                        } label: {
                            Text(term)
                                .font(.caption.weight(.semibold))
                                .foregroundStyle(isSelected ? .white : DoseTheme.ink)
                                .padding(.horizontal, 12)
                                .frame(height: 34)
                                .background(isSelected ? DoseTheme.accentSolid : DoseTheme.subtleSurface, in: Capsule())
                        }
                        .buttonStyle(.elastic)
                    }
                }
            }

            // Instant equivalence cards
            if matches.isEmpty {
                Text("No offline brand match for \"\(viewModel.travelSearchQuery)\". Try Dolo 650, Combiflam, Co-codamol, Doliprane, 泰诺, 999感冒灵, Napa, Panadol, or Lipitor.")
                    .font(.caption)
                    .foregroundStyle(DoseTheme.secondaryInk)
                    .padding(16)
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .background(DoseTheme.surface, in: RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous))
                    .overlay(
                        RoundedRectangle(cornerRadius: DoseTheme.cardRadius, style: .continuous)
                            .strokeBorder(DoseTheme.borderSubtle, lineWidth: 1)
                    )
            } else {
                LazyVStack(spacing: 12) {
                    ForEach(matches.prefix(8)) { result in
                        equivalenceResultCard(result)
                    }
                }
            }
        }
    }

    private func equivalenceResultCard(_ result: InternationalBrandLookupResult) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            AdaptableStack(horizontalAlignment: .leading, verticalAlignment: .firstTextBaseline, spacing: 6) {
                Text(result.matchedBrand)
                    .font(.subheadline.bold())
                    .foregroundStyle(DoseTheme.ink)
                Spacer()
                Text("WHO INN: \(result.whoInnName.capitalized)")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(DoseTheme.accent)
                    .padding(.horizontal, 8)
                    .padding(.vertical, 3)
                    .background(DoseTheme.softMint, in: Capsule())
            }

            VStack(spacing: 5) {
                equivalentRow(flag: "🇺🇸", code: "US", value: result.equivalents.US ?? "—", highlight: result.region == "US" || viewModel.selectedTravelCountry == .us)
                if let val = result.equivalents.IN, !val.isEmpty {
                    equivalentRow(flag: "🇮🇳", code: "IN", value: val, highlight: result.region == "IN" || viewModel.selectedTravelCountry == .india)
                }
                if let val = result.equivalents.UK, !val.isEmpty {
                    equivalentRow(flag: "🇬🇧", code: "UK", value: val, highlight: result.region == "UK" || viewModel.selectedTravelCountry == .uk)
                }
                if let val = result.equivalents.EU, !val.isEmpty {
                    equivalentRow(flag: "🇪🇺", code: "EU", value: val, highlight: result.region == "EU" || viewModel.selectedTravelCountry == .eu)
                }
                if let val = result.equivalents.CN, !val.isEmpty {
                    equivalentRow(flag: "🇨🇳", code: "CN", value: val, highlight: result.region == "CN" || viewModel.selectedTravelCountry == .cn)
                }
                if let val = result.equivalents.BD, !val.isEmpty {
                    equivalentRow(flag: "🇧🇩", code: "BD", value: val, highlight: result.region == "BD" || viewModel.selectedTravelCountry == .bd)
                }
                if let val = result.equivalents.SG, !val.isEmpty {
                    equivalentRow(flag: "🇸🇬", code: "SG", value: val, highlight: result.region == "SG" || viewModel.selectedTravelCountry == .sg)
                }
            }

            HStack {
                Text(result.therapeuticClass)
                    .font(.caption2)
                    .foregroundStyle(DoseTheme.secondaryInk)
                Text("· RxCUI \(result.rxcui)")
                    .font(.system(.caption2, design: .monospaced))
                    .foregroundStyle(DoseTheme.secondaryInk)
                Spacer()
                Text("Offline verified")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(DoseTheme.accent)
            }
        }
        .padding(14)
        .glassSurface(.rect(cornerRadius: DoseTheme.cardRadius), style: DosePiecesStyle.glassCard)
        .doseCardBorder(cornerRadius: DoseTheme.cardRadius)
        .contextMenu {
            Button {
                viewModel.copySafeInternationalEquivalents(for: result)
            } label: {
                Label("Copy 7-region equivalents", systemImage: "doc.on.doc")
            }
        }
        .accessibilityElement(children: .combine)
        .accessibilityLabel("\(result.matchedBrand), WHO generic \(result.whoInnName). US equivalent \(result.equivalents.US ?? "none"). India \(result.equivalents.IN ?? "none"). UK \(result.equivalents.UK ?? "none"). EU \(result.equivalents.EU ?? "none"). China \(result.equivalents.CN ?? "none"). Bangladesh \(result.equivalents.BD ?? "none"). Singapore \(result.equivalents.SG ?? "none").")
        .accessibilityAction(named: "Copy international equivalents") {
            viewModel.copySafeInternationalEquivalents(for: result)
        }
    }

    private func equivalentRow(flag: String, code: String, value: String, highlight: Bool) -> some View {
        HStack(spacing: 8) {
            Text("\(flag) \(code)")
                .font(.system(.caption2, design: .monospaced).bold())
                .foregroundStyle(highlight ? DoseTheme.accent : DoseTheme.secondaryInk)
                .frame(width: 48, alignment: .leading)
            Text(value)
                .font(.caption.weight(highlight ? .bold : .medium))
                .foregroundStyle(DoseTheme.ink)
                .lineLimit(1)
                .minimumScaleFactor(0.85)
            Spacer()
        }
        .padding(.horizontal, 10)
        .padding(.vertical, 6)
        .background(highlight ? DoseTheme.softMint.opacity(0.6) : DoseTheme.subtleSurface.opacity(0.75), in: RoundedRectangle(cornerRadius: 8, style: .continuous))
    }
}
