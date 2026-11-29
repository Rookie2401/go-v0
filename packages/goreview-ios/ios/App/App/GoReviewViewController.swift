import Capacitor
import UIKit

final class GoReviewViewController: CAPBridgeViewController {
    override var preferredStatusBarStyle: UIStatusBarStyle {
        .lightContent
    }

    public override func capacitorDidLoad() {
        bridge?.registerPluginInstance(GoReviewNativePlugin())
    }
}
