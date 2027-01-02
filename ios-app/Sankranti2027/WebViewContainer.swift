import SwiftUI
import UIKit
import WebKit

struct WebViewContainer: UIViewRepresentable {
    func makeCoordinator() -> Coordinator {
        Coordinator()
    }

    func makeUIView(context: Context) -> WKWebView {
        let contentController = WKUserContentController()
        contentController.add(context.coordinator, name: "sankrantiIOS")

        let bridgeJS = """
        (function() {
          window.__sankrantiIOSPermState = window.__sankrantiIOSPermState || 'default';
          window.SankrantiIOS = {
            isNativeApp: function() { return true; },
            getNotificationPermission: function() { return window.__sankrantiIOSPermState || 'default'; },
            requestNotificationPermission: function() {
              window.webkit.messageHandlers.sankrantiIOS.postMessage({ action: 'requestNotificationPermission' });
            },
            openNotificationSettings: function() {
              window.webkit.messageHandlers.sankrantiIOS.postMessage({ action: 'openNotificationSettings' });
            },
            showNotification: function(title, body, tag) {
              window.webkit.messageHandlers.sankrantiIOS.postMessage({
                action: 'showNotification',
                title: String(title || 'Sankranti 2027'),
                body: String(body || ''),
                tag: String(tag || 'sankranti-2027')
              });
              return true;
            }
          };
        })();
        """

        let script = WKUserScript(
            source: bridgeJS,
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        )
        contentController.addUserScript(script)

        let config = WKWebViewConfiguration()
        config.userContentController = contentController
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []

        let webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = context.coordinator
        webView.uiDelegate = context.coordinator
        webView.scrollView.bounces = false
        webView.backgroundColor = UIColor(red: 0.12, green: 0.37, blue: 0.18, alpha: 1.0)
        webView.isOpaque = false

        context.coordinator.webView = webView
        webView.load(URLRequest(url: AppConfig.appLaunchURL))

        NotificationManager.shared.promptOnFirstLaunchIfNeeded { state in
            context.coordinator.pushPermissionState(state)
        }

        return webView
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {
        // Keep current loaded session
    }

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
        weak var webView: WKWebView?

        override init() {
            super.init()
            NotificationCenter.default.addObserver(
                self,
                selector: #selector(appDidBecomeActive),
                name: UIApplication.didBecomeActiveNotification,
                object: nil
            )
        }

        deinit {
            NotificationCenter.default.removeObserver(self)
        }

        @objc private func appDidBecomeActive() {
            NotificationManager.shared.getPermissionState { [weak self] state in
                self?.pushPermissionState(state)
            }
        }

        func pushPermissionState(_ state: String) {
            let safe = state.replacingOccurrences(of: "'", with: "")
            let js = """
            window.__sankrantiIOSPermState = '\(safe)';
            if (window.__onSankrantiNativePermission) { window.__onSankrantiNativePermission('\(safe)'); }
            """
            DispatchQueue.main.async {
                self.webView?.evaluateJavaScript(js, completionHandler: nil)
            }
        }

        func userContentController(
            _ userContentController: WKUserContentController,
            didReceive message: WKScriptMessage
        ) {
            guard message.name == "sankrantiIOS",
                  let body = message.body as? [String: Any],
                  let action = body["action"] as? String else {
                return
            }

            switch action {
            case "requestNotificationPermission":
                NotificationManager.shared.requestPermission { [weak self] state in
                    self?.pushPermissionState(state)
                }
            case "openNotificationSettings":
                NotificationManager.shared.openAppNotificationSettings()
            case "showNotification":
                let title = (body["title"] as? String) ?? "Sankranti 2027"
                let text = (body["body"] as? String) ?? ""
                let tag = (body["tag"] as? String) ?? UUID().uuidString
                NotificationManager.shared.showLocalNotification(
                    title: title,
                    body: text,
                    identifier: tag
                )
            default:
                break
            }
        }

        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            NotificationManager.shared.getPermissionState { [weak self] state in
                self?.pushPermissionState(state)
            }
        }

        func webView(
            _ webView: WKWebView,
            decidePolicyFor navigationAction: WKNavigationAction,
            decisionHandler: @escaping (WKNavigationActionPolicy) -> Void
        ) {
            guard let url = navigationAction.request.url else {
                decisionHandler(.allow)
                return
            }

            let scheme = url.scheme?.lowercased() ?? ""
            let host = url.host?.lowercased() ?? ""

            if (scheme == "https" || scheme == "http") && host == AppConfig.allowedHost {
                decisionHandler(.allow)
                return
            }

            if navigationAction.navigationType == .linkActivated || scheme == "tel" || scheme == "maps" {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
                decisionHandler(.cancel)
                return
            }

            decisionHandler(.allow)
        }

        func webView(
            _ webView: WKWebView,
            createWebViewWith configuration: WKWebViewConfiguration,
            for navigationAction: WKNavigationAction,
            windowFeatures: WKWindowFeatures
        ) -> WKWebView? {
            if let url = navigationAction.request.url {
                UIApplication.shared.open(url, options: [:], completionHandler: nil)
            }
            return nil
        }

        func webView(
            _ webView: WKWebView,
            requestMediaCapturePermissionFor origin: WKSecurityOrigin,
            initiatedByFrame frame: WKFrameInfo,
            type: WKMediaCaptureType,
            decisionHandler: @escaping (WKPermissionDecision) -> Void
        ) {
            if origin.host.lowercased() == AppConfig.allowedHost {
                decisionHandler(.grant)
            } else {
                decisionHandler(.prompt)
            }
        }
    }
}
