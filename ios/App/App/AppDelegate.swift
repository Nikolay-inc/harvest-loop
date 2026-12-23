import AVFAudio
import Capacitor
import GoogleMobileAds
import UIKit
import WebKit

// Запуск приложения (перенесено из Tinker Stack).
//
// UIScene: приложения, собранные с SDK iOS 27 (Xcode 27), без сценового жизненного цикла iOS 27 не запускает
// («UIScene life cycle is required for apps built with this SDK» — приложение закрывается сразу после запуска).
// Окно с CAPBridgeViewController (Main.storyboard) создаёт SceneDelegate по UIApplicationSceneManifest в Info.plist;
// ссылки и Universal Links сцена передаёт в Capacitor, как раньше делал AppDelegate.

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    // При сценовом жизненном цикле окно принадлежит сцене; SceneDelegate кладёт его и сюда — для плагинов,
    // которые ищут окно через UIApplication.shared.delegate?.window.
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        GameAudio.shared.start()
        return true
    }

    // MARK: UIScene

    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession, options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        config.storyboard = UIStoryboard(name: "Main", bundle: nil)
        return config
    }

    // Без сцен (на случай старого пути запуска) — ссылки приходят сюда.
    func application(_ app: UIApplication, open url: URL, options: [UIApplication.OpenURLOptionsKey: Any] = [:]) -> Bool {
        return ApplicationDelegateProxy.shared.application(app, open: url, options: options)
    }

    func application(_ application: UIApplication, continue userActivity: NSUserActivity, restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void) -> Bool {
        return ApplicationDelegateProxy.shared.application(application, continue: userActivity, restorationHandler: restorationHandler)
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {

    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }
        // Окно из Main.storyboard UIKit создаёт сам (UISceneStoryboardFile); если нет — создаём вручную.
        if window == nil {
            let w = UIWindow(windowScene: windowScene)
            w.rootViewController = UIStoryboard(name: "Main", bundle: nil).instantiateInitialViewController()
            window = w
        }
        window?.makeKeyAndVisible()
        (UIApplication.shared.delegate as? AppDelegate)?.window = window
        if let web = (window?.rootViewController as? CAPBridgeViewController)?.webView {
            GameAudio.shared.attach(web)
        }

        // Приложение открыли ссылкой или Universal Link — передаём в Capacitor (App.getLaunchUrl, appUrlOpen).
        // На следующем витке главного цикла: окно уже показано, мост и плагины созданы (как в Capacitor 9).
        let urls = connectionOptions.urlContexts
        let activities = connectionOptions.userActivities.filter { $0.activityType == NSUserActivityTypeBrowsingWeb }
        if !urls.isEmpty || !activities.isEmpty {
            DispatchQueue.main.async { [weak self] in
                urls.forEach { self?.open($0) }
                activities.forEach { _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: $0) { _ in } }
            }
        }
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        URLContexts.forEach(open)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, continue: userActivity) { _ in }
    }

    private func open(_ context: UIOpenURLContext) {
        var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
        options[.sourceApplication] = context.options.sourceApplication
        options[.annotation] = context.options.annotation
        options[.openInPlace] = context.options.openInPlace
        _ = ApplicationDelegateProxy.shared.application(UIApplication.shared, open: context.url, options: options)
    }
}

// MARK: Звук

/// Аудиосессия игры. Звук делает веб-часть (src/audio/), но система может отобрать у приложения сессию: звонок, Siri,
/// ролик, перезапуск медиаслужб. Тогда сессию включаем заново и говорим веб-части пересоздать звук.
final class GameAudio: NSObject, WKScriptMessageHandlerWithReply {

    static let shared = GameAudio()

    /// `.ambient` — игра молчит в беззвучном режиме. Чтобы звучала всегда, поставить `.playback`.
    /// Музыку игрока не глушит ни то, ни другое (`mixWithOthers`). Веб-часть получает это же значение в ответе `restore`.
    private static let category: AVAudioSession.Category = .ambient

    private weak var web: WKWebView?

    func start() {
        // Рекламный SDK иначе сам меняет категорию на время ролика и не всегда возвращает её.
        MobileAds.shared.audioVideoManager.isAudioSessionApplicationManaged = true
        activate()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(activate), name: UIApplication.didBecomeActiveNotification, object: nil)
        center.addObserver(self, selector: #selector(interrupted), name: AVAudioSession.interruptionNotification, object: nil)
        center.addObserver(self, selector: #selector(servicesReset), name: AVAudioSession.mediaServicesWereResetNotification, object: nil)
    }

    /// Веб-часть просит вернуть сессию после ролика и окон согласия: `webkit.messageHandlers.hlAudio.postMessage('restore')`.
    func attach(_ webView: WKWebView) {
        web = webView
        webView.configuration.userContentController.addScriptMessageHandler(self, contentWorld: .page, name: "hlAudio")
    }

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage, replyHandler: @escaping (Any?, String?) -> Void) {
        activate()
        replyHandler(Self.category == .ambient ? "ambient" : "playback", nil)
    }

    @objc private func activate() {
        let session = AVAudioSession.sharedInstance()
        do {
            try session.setCategory(Self.category, options: [.mixWithOthers])
            try session.setActive(true)
        } catch {
            NSLog("[audio] session: \(error.localizedDescription)")
        }
    }

    @objc private func interrupted(_ note: Notification) {
        guard let raw = note.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
              AVAudioSession.InterruptionType(rawValue: raw) == .ended else { return }
        reset()
    }

    @objc private func servicesReset() {
        reset()
    }

    /// Уведомления о сессии приходят не в главном потоке.
    private func reset() {
        DispatchQueue.main.async { [weak self] in
            self?.activate()
            self?.web?.evaluateJavaScript("window.dispatchEvent(new Event('hl-audio-reset'))", completionHandler: nil)
        }
    }
}
