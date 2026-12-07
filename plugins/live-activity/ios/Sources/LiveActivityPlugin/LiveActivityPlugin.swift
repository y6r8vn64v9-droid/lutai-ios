import Foundation
import Capacitor
import ActivityKit

@objc(LiveActivityPlugin)
public class LiveActivityPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "LiveActivityPlugin"
    public let jsName = "LiveActivity"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "isSupported", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "start", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "update", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "end", returnType: CAPPluginReturnPromise)
    ]

    @objc public func isSupported(_ call: CAPPluginCall) {
        if #available(iOS 16.1, *) {
            call.resolve(["supported": ActivityAuthorizationInfo().areActivitiesEnabled])
        } else {
            call.resolve(["supported": false])
        }
    }

    @objc public func start(_ call: CAPPluginCall) {
        guard #available(iOS 16.1, *) else {
            call.reject("Live Activities require iOS 16.1 or later")
            return
        }
        guard ActivityAuthorizationInfo().areActivitiesEnabled else {
            call.reject("Live Activities are disabled in Settings")
            return
        }

        let title = call.getString("title") ?? "鹿台"
        let body = call.getString("body") ?? ""

        endAllActivities()

        let attributes = LutaiActivityAttributes(title: title)
        let state = LutaiActivityAttributes.ContentState(body: body)
        do {
            let activity = try Activity<LutaiActivityAttributes>.request(
                attributes: attributes,
                contentState: state,
                pushType: nil
            )
            call.resolve(["id": activity.id])
        } catch {
            call.reject(error.localizedDescription)
        }
    }

    @objc public func update(_ call: CAPPluginCall) {
        guard #available(iOS 16.1, *) else {
            call.reject("Live Activities require iOS 16.1 or later")
            return
        }
        let body = call.getString("body") ?? ""
        let state = LutaiActivityAttributes.ContentState(body: body)
        Task {
            for activity in Activity<LutaiActivityAttributes>.activities {
                await activity.update(using: state)
            }
            call.resolve([:])
        }
    }

    @objc public func end(_ call: CAPPluginCall) {
        guard #available(iOS 16.1, *) else {
            call.resolve([:])
            return
        }
        Task {
            await endAllActivitiesAsync()
            call.resolve([:])
        }
    }

    @available(iOS 16.1, *)
    private func endAllActivities() {
        Task {
            await endAllActivitiesAsync()
        }
    }

    @available(iOS 16.1, *)
    private func endAllActivitiesAsync() async {
        for activity in Activity<LutaiActivityAttributes>.activities {
            await activity.end(using: activity.contentState, dismissalPolicy: .immediate)
        }
    }
}
