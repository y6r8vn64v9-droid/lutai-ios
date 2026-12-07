import SwiftUI
import WidgetKit
import ActivityKit

struct LutaiLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: LutaiActivityAttributes.self) { context in
            VStack(alignment: .leading, spacing: 6) {
                HStack {
                    Image(systemName: "building.2.fill")
                        .foregroundColor(.blue)
                    Text(context.attributes.title)
                        .font(.headline)
                    Spacer()
                    Text(context.state.updatedAt, style: .time)
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
                Text(context.state.body)
                    .font(.subheadline)
                    .lineLimit(3)
            }
            .padding(14)
            .activityBackgroundTint(Color(.systemBackground))
            .activitySystemActionForegroundColor(.blue)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.attributes.title, systemImage: "building.2")
                        .font(.caption)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.updatedAt, style: .time)
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.body)
                        .font(.subheadline)
                        .lineLimit(2)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("鹿台 · 客户管理")
                        .font(.caption2)
                        .foregroundColor(.secondary)
                }
            } compactLeading: {
                Image(systemName: "building.2.fill")
                    .foregroundColor(.blue)
            } compactTrailing: {
                Text(context.state.updatedAt, style: .time)
                    .font(.caption2)
            } minimal: {
                Image(systemName: "building.2.fill")
                    .foregroundColor(.blue)
            }
            .widgetURL(URL(string: "capacitor://localhost"))
            .keylineTint(.blue)
        }
    }
}
