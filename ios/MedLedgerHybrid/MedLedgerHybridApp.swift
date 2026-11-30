import SwiftUI
import UIKit

/// Thin UIApplicationDelegate adaptor so GoogleUtilities/FirebaseAuth sees a conforming
/// UIApplicationDelegate on SwiftUI lifecycle apps (eliminates [I-SWZ001014] console warning).
final class MedLedgerAppDelegate: NSObject, UIApplicationDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        FirebaseManager.shared.configureIfPlistPresent()
        return true
    }
}

@main
struct MedLedgerHybridApp: App {
    @UIApplicationDelegateAdaptor(MedLedgerAppDelegate.self) private var appDelegate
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
