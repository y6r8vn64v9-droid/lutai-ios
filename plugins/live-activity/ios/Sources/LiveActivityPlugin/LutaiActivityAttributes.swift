import Foundation
import ActivityKit

public struct LutaiActivityAttributes: ActivityAttributes {
    public typealias ContentState = LutaiActivityAttributes.ContentState

    public var title: String

    public init(title: String) {
        self.title = title
    }

    public struct ContentState: Codable, Hashable {
        public var body: String
        public var updatedAt: Date

        public init(body: String, updatedAt: Date = Date()) {
            self.body = body
            self.updatedAt = updatedAt
        }
    }
}
