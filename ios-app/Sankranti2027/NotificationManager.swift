import Foundation
import UIKit
import UserNotifications

final class NotificationManager: NSObject, UNUserNotificationCenterDelegate {
    static let shared = NotificationManager()

    private let askedKey = "sankranti2027_ios_asked_notif"
    private let spotsInitKey = "sankranti2027_ios_spots_init"
    private let trafficInitKey = "sankranti2027_ios_traffic_init"
    private let seenSpotsKey = "sankranti2027_ios_seen_spots"
    private let seenTrafficKey = "sankranti2027_ios_seen_traffic"

    private override init() {
        super.init()
    }

    func configure() {
        UNUserNotificationCenter.current().delegate = self
    }

    func getPermissionState(completion: @escaping (String) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            let state: String
            switch settings.authorizationStatus {
            case .authorized, .provisional, .ephemeral:
                state = "granted"
            case .denied:
                state = "denied"
            case .notDetermined:
                state = "default"
            @unknown default:
                state = "default"
            }
            DispatchQueue.main.async {
                completion(state)
            }
        }
    }

    func promptOnFirstLaunchIfNeeded(onStateChange: @escaping (String) -> Void) {
        if UserDefaults.standard.bool(forKey: askedKey) {
            getPermissionState(completion: onStateChange)
            return
        }
        UserDefaults.standard.set(true, forKey: askedKey)
        requestPermission(completion: onStateChange)
    }

    func requestPermission(completion: @escaping (String) -> Void) {
        UNUserNotificationCenter.current().getNotificationSettings { settings in
            if settings.authorizationStatus == .denied {
                DispatchQueue.main.async {
                    self.openAppNotificationSettings()
                    completion("denied")
                }
                return
            }

            if settings.authorizationStatus == .authorized || settings.authorizationStatus == .provisional {
                self.showLocalNotification(
                    title: "🔔 Sankranti 2027 Notifications Active!",
                    body: "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ iPhone లో అలర్ట్ వస్తుంది!",
                    identifier: "sankranti-welcome"
                )
                DispatchQueue.main.async {
                    completion("granted")
                }
                return
            }

            UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
                if granted {
                    self.showLocalNotification(
                        title: "🔔 Sankranti 2027 Notifications Active!",
                        body: "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయిన వెంటనే మీ iPhone లో అలర్ట్ వస్తుంది!",
                        identifier: "sankranti-welcome"
                    )
                }
                DispatchQueue.main.async {
                    completion(granted ? "granted" : "denied")
                }
            }
        }
    }

    func openAppNotificationSettings() {
        DispatchQueue.main.async {
            if let url = URL(string: UIApplication.openSettingsURLString),
               UIApplication.shared.canOpenURL(url) {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
        }
    }

    func showLocalNotification(title: String, body: String, identifier: String) {
        let content = UNMutableNotificationContent()
        content.title = title.isEmpty ? "Sankranti 2027" : title
        content.body = body
        content.sound = .default

        let request = UNNotificationRequest(
            identifier: identifier.isEmpty ? UUID().uuidString : identifier,
            content: content,
            trigger: nil
        )
        UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
    }

    func pollBackendForNewAlerts(completion: @escaping (Bool) -> Void) {
        getPermissionState { state in
            guard state == "granted" else {
                completion(false)
                return
            }

            let group = DispatchGroup()
            var anySuccess = false

            group.enter()
            self.checkEndpoint(
                url: AppConfig.spotsAPIURL,
                initKey: self.spotsInitKey,
                seenKey: self.seenSpotsKey,
                kind: "spot"
            ) { ok in
                if ok { anySuccess = true }
                group.leave()
            }

            group.enter()
            self.checkEndpoint(
                url: AppConfig.trafficAPIURL,
                initKey: self.trafficInitKey,
                seenKey: self.seenTrafficKey,
                kind: "traffic"
            ) { ok in
                if ok { anySuccess = true }
                group.leave()
            }

            group.notify(queue: .main) {
                completion(anySuccess)
            }
        }
    }

    private func checkEndpoint(
        url: URL,
        initKey: String,
        seenKey: String,
        kind: String,
        completion: @escaping (Bool) -> Void
    ) {
        var req = URLRequest(url: url)
        req.timeoutInterval = 10
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, _ in
            guard let http = response as? HTTPURLResponse,
                  http.statusCode == 200,
                  let data = data,
                  let list = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] else {
                completion(false)
                return
            }

            let defaults = UserDefaults.standard
            let initialized = defaults.bool(forKey: initKey)
            var seen = Set(defaults.stringArray(forKey: seenKey) ?? [])

            for item in list {
                let idValue = item["id"].map { "\($0)" } ?? ""
                guard !idValue.isEmpty else { continue }

                if initialized && !seen.contains(idValue) {
                    if kind == "spot" {
                        let village = (item["village_name"] as? String) ?? "New Location"
                        let startTime = (item["start_time"] as? String) ?? ""
                        let body = "కొత్త రికార్డింగ్ డాన్స్ అప్‌లోడ్ అయ్యింది"
                            + (startTime.isEmpty ? "" : " • \(startTime)")
                            + " — Tap to visit!"
                        self.showLocalNotification(
                            title: "🔥 \(village)",
                            body: body,
                            identifier: "spot-\(idValue)"
                        )
                    } else {
                        let label = (item["location_label"] as? String)
                            ?? (item["village_name"] as? String)
                            ?? "Nearby Road"
                        self.showLocalNotification(
                            title: "🚨 Traffic Alert: \(label)",
                            body: "ట్రాఫిక్ అలర్ట్ వీడియో అప్‌లోడ్ అయ్యింది • Tap to watch video!",
                            identifier: "traffic-\(idValue)"
                        )
                    }
                }
                seen.insert(idValue)
            }

            defaults.set(true, forKey: initKey)
            defaults.set(Array(seen.prefix(100)), forKey: seenKey)
            completion(true)
        }.resume()
    }

    // Show YouTube-style banner + sound even while the iOS app is open in foreground
    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound, .badge])
    }
}
