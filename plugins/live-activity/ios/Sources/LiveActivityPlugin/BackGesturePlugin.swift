import Foundation
import Capacitor
import UIKit

@objc(BackGesturePlugin)
public class BackGesturePlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "BackGesturePlugin"
    public let jsName = "BackGesture"
    public let pluginMethods: [CAPPluginMethod] = []

    private var edgePan: UIScreenEdgePanGestureRecognizer?

    override public func load() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, let vc = self.bridge?.viewController else { return }
            let pan = UIScreenEdgePanGestureRecognizer(target: self, action: #selector(self.handleEdgePan(_:)))
            pan.edges = .left
            vc.view.addGestureRecognizer(pan)
            self.edgePan = pan
        }
    }

    @objc private func handleEdgePan(_ sender: UIScreenEdgePanGestureRecognizer) {
        if sender.state == .ended {
            notifyListeners("back", data: nil)
        }
    }
}
