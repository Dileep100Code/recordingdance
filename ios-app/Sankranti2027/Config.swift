import Foundation

enum AppConfig {
    static var baseURL: String {
        if let raw = Bundle.main.object(forInfoDictionaryKey: "APP_BASE_URL") as? String {
            let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
            if trimmed.hasPrefix("https://") || trimmed.hasPrefix("http://") {
                return trimmed.hasSuffix("/") ? String(trimmed.dropLast()) : trimmed
            }
        }
        return "https://recordingdance.vercel.app"
    }

    static var appLaunchURL: URL {
        URL(string: "\(baseURL)/?app=ios")!
    }

    static var allowedHost: String {
        URL(string: baseURL)?.host?.lowercased() ?? "recordingdance.vercel.app"
    }

    static var spotsAPIURL: URL {
        URL(string: "\(baseURL)/api/spots?limit=12")!
    }

    static var trafficAPIURL: URL {
        URL(string: "\(baseURL)/api/traffic-alerts?limit=12")!
    }
}
