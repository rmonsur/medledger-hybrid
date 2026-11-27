import SwiftUI

@main
struct MedLedgerHybridApp: App {
    @State private var viewModel: LedgerViewModel

    init() {
        // CRITICAL: Configure Firebase App Check BEFORE FirebaseApp.configure(),
        // and BEFORE any Firebase SDK singleton or ViewModel is initialized.
        // Runs cleanly in Local Simulator Mode when GoogleService-Info.plist is absent.
        FirebaseManager.shared.configureIfPlistPresent()
        _viewModel = State(initialValue: LedgerViewModel())
    }

    var body: some Scene {
        WindowGroup {
            ContentView(viewModel: viewModel)
                .tint(MedTheme.deepTeal)
                .task {
                    await viewModel.bootstrap()
                }
        }
    }
}
