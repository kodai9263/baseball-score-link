import Capacitor
import UIKit
import StoreKit

class ScoreViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(ScoreDevicePlugin())
        bridge?.registerPluginInstance(ScoreBillingPlugin())
    }
}

@objc(ScoreDevicePlugin)
public class ScoreDevicePlugin: CAPPlugin, CAPBridgedPlugin, UIDocumentPickerDelegate {
    public let identifier = "ScoreDevicePlugin"
    public let jsName = "ScoreDevice"
    public let pluginMethods: [CAPPluginMethod] = [CAPPluginMethod(name: "exportBackup", returnType: CAPPluginReturnPromise)]
    private var pendingExport: CAPPluginCall?
    private var temporaryFolder: URL?

    @objc func exportBackup(_ call: CAPPluginCall) {
        guard let content = call.getString("content"), let data = content.data(using: .utf8),
              data.count <= 10 * 1024 * 1024,
              let filename = call.getString("filename"),
              filename.range(of: "^scorebook-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.json$", options: .regularExpression) != nil,
              (try? JSONSerialization.jsonObject(with: data)) is [String: Any] else {
            call.reject("バックアップの形式が正しくありません。")
            return
        }
        DispatchQueue.main.async {
            guard self.pendingExport == nil, let controller = self.bridge?.viewController,
                  controller.presentedViewController == nil else {
                call.reject("別の操作を完了してからお試しください。")
                return
            }
            do {
                let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
                try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
                self.temporaryFolder = folder
                let file = folder.appendingPathComponent(filename)
                try data.write(to: file, options: [.atomic, .completeFileProtection])
                let picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
                picker.delegate = self
                self.pendingExport = call
                controller.present(picker, animated: true)
            } catch {
                self.cleanTemporaryFile()
                call.reject("バックアップを書き出せませんでした。")
            }
        }
    }

    public func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        pendingExport?.resolve(["saved": !urls.isEmpty])
        pendingExport = nil
        cleanTemporaryFile()
    }

    public func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) {
        pendingExport?.resolve(["saved": false])
        pendingExport = nil
        cleanTemporaryFile()
    }

    private func cleanTemporaryFile() {
        // この操作が作成した一時コピーだけを片付ける。ユーザーの保存先は変更しない。
        if let folder = temporaryFolder { try? FileManager.default.removeItem(at: folder) }
        temporaryFolder = nil
    }
}

@objc(ScoreBillingPlugin)
public class ScoreBillingPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "ScoreBillingPlugin"
    public let jsName = "ScoreBilling"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "product", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "purchase", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "restore", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "pending", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "finish", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "manage", returnType: CAPPluginReturnPromise)
    ]
    private let productID = "com.kodai.baseballscorelink.team.monthly"
    private var updates: Task<Void, Never>?
    private var purchasing = false

    public override func load() {
        updates = Task { [weak self] in
            for await result in Transaction.updates {
                guard let self, case .verified(let transaction) = result,
                      transaction.productID == self.productID else { continue }
                self.notifyListeners("transactionAvailable", data: ["transactionId": String(transaction.id)])
            }
        }
    }
    deinit { updates?.cancel() }

    @objc func product(_ call: CAPPluginCall) {
        Task {
            do {
                guard let product = try await Product.products(for: [productID]).first,
                      product.type == .autoRenewable else { call.reject("購入の準備が完了していません。"); return }
                call.resolve(["id": product.id, "displayPrice": product.displayPrice, "name": product.displayName])
            } catch { call.reject("価格を取得できませんでした。通信状況を確認してください。") }
        }
    }
    @objc func purchase(_ call: CAPPluginCall) {
        guard let tokenString = call.getString("appAccountToken"), let token = UUID(uuidString: tokenString) else {
            call.reject("購入するチームを確認できませんでした。"); return
        }
        Task { @MainActor in
            guard !self.purchasing else { call.reject("購入処理中です。"); return }
            self.purchasing = true
            defer { self.purchasing = false }
            do {
                // 同じAppleアカウントの契約を別チームへ付け替えたり、二重購入させない。
                for await result in Transaction.currentEntitlements {
                    if case .verified(let transaction) = result, transaction.productID == self.productID {
                        call.resolve(["status": "purchased", "transactionId": String(transaction.id)]); return
                    }
                }
                guard let product = try await Product.products(for: [self.productID]).first else {
                    call.reject("購入の準備が完了していません。"); return
                }
                switch try await product.purchase(options: [.appAccountToken(token)]) {
                case .success(let verification):
                    guard case .verified(let transaction) = verification else { call.reject("Appleの購入情報を確認できません。"); return }
                    call.resolve(["status": "purchased", "transactionId": String(transaction.id)])
                case .pending: call.resolve(["status": "pending"])
                case .userCancelled: call.resolve(["status": "cancelled"])
                @unknown default: call.reject("購入状態を確認できませんでした。購入の復元をお試しください。")
                }
            } catch { call.reject("購入を完了できませんでした。購入の復元をお試しください。") }
        }
    }
    private func transactionIDs() async -> [String] {
        var ids = Set<String>()
        for await result in Transaction.currentEntitlements {
            if case .verified(let transaction) = result, transaction.productID == productID { ids.insert(String(transaction.id)) }
        }
        for await result in Transaction.unfinished {
            if case .verified(let transaction) = result, transaction.productID == productID { ids.insert(String(transaction.id)) }
        }
        return ids.sorted()
    }
    @objc func pending(_ call: CAPPluginCall) {
        Task { call.resolve(["transactionIds": await transactionIDs()]) }
    }
    @objc func restore(_ call: CAPPluginCall) {
        Task {
            do { try await AppStore.sync(); call.resolve(["transactionIds": await transactionIDs()]) }
            catch { call.reject("購入を復元できませんでした。Appleアカウントと通信状況を確認してください。") }
        }
    }
    @objc func finish(_ call: CAPPluginCall) {
        guard let id = call.getString("transactionId") else { call.reject("購入情報がありません。"); return }
        Task {
            // サーバーへの反映が成功した購入だけを完了する。失敗時は次回起動で再試行する。
            for await result in Transaction.unfinished {
                if case .verified(let transaction) = result, transaction.productID == productID, String(transaction.id) == id {
                    await transaction.finish()
                }
            }
            call.resolve()
        }
    }
    @objc func manage(_ call: CAPPluginCall) {
        Task { @MainActor in
            guard let scene = self.bridge?.viewController?.view.window?.windowScene else { call.reject("契約管理画面を開けませんでした。"); return }
            do { try await AppStore.showManageSubscriptions(in: scene); call.resolve() }
            catch { call.reject("契約管理画面を開けませんでした。") }
        }
    }
}
