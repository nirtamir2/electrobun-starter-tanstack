import AppKit
import Foundation

private struct OverlayCursorPayload: Decodable {
    let hue: Double
    let label: String
    let peerId: String
    let pressed: Bool
    let x: Double
    let y: Double
}

private struct OverlayStatePayload: Decodable {
    let cursors: [OverlayCursorPayload]
    let enabled: Bool
}

private final class CursorLayerBundle {
    let container = CALayer()
    let glow = CALayer()
    let arrow = CAShapeLayer()
    let accent = CAShapeLayer()
    let labelBackground = CALayer()
    let labelText = CATextLayer()

    init() {
        glow.bounds = CGRect(x: 0, y: 0, width: 22, height: 22)
        glow.cornerRadius = 11
        glow.opacity = 0.34

        arrow.fillColor = NSColor(calibratedWhite: 1, alpha: 0.98).cgColor
        arrow.strokeColor = NSColor(calibratedWhite: 0.06, alpha: 0.94).cgColor
        arrow.lineWidth = 1.8
        arrow.lineJoin = .round
        arrow.path = Self.cursorPath().cgPath
        arrow.bounds = CGRect(x: 0, y: 0, width: 24, height: 32)
        arrow.anchorPoint = CGPoint(x: 0, y: 0)

        accent.fillColor = nil
        accent.lineWidth = 1.65
        accent.lineCap = .round
        accent.path = Self.accentPath().cgPath
        accent.bounds = CGRect(x: 0, y: 0, width: 24, height: 32)
        accent.anchorPoint = CGPoint(x: 0, y: 0)

        labelBackground.cornerRadius = 11
        labelBackground.borderWidth = 1
        labelBackground.shadowOpacity = 0.26
        labelBackground.shadowRadius = 14
        labelBackground.shadowOffset = CGSize(width: 0, height: 8)

        labelText.font = NSFont.systemFont(ofSize: 9, weight: .medium)
        labelText.fontSize = 9
        labelText.alignmentMode = .center
        labelText.foregroundColor = NSColor.white.cgColor
        labelText.contentsScale = NSScreen.main?.backingScaleFactor ?? 2
        labelText.truncationMode = .end

        container.addSublayer(glow)
        container.addSublayer(arrow)
        container.addSublayer(accent)
        container.addSublayer(labelBackground)
        container.addSublayer(labelText)
    }

    func apply(cursor: OverlayCursorPayload, in bounds: CGRect) {
        CATransaction.begin()
        CATransaction.setDisableActions(false)
        CATransaction.setAnimationDuration(0.085)
        CATransaction.setAnimationTimingFunction(CAMediaTimingFunction(name: .easeOut))

        let point = CGPoint(
            x: max(0, min(1, cursor.x)) * bounds.width,
            y: max(0, min(1, cursor.y)) * bounds.height
        )

        container.position = point
        glow.position = CGPoint(x: 10, y: 10)
        arrow.position = .zero
        accent.position = .zero

        let accentColor = NSColor(calibratedHue: CGFloat(cursor.hue / 360.0), saturation: 0.82, brightness: 0.92, alpha: 0.95)
        glow.backgroundColor = accentColor.withAlphaComponent(0.24).cgColor
        glow.shadowColor = accentColor.cgColor
        glow.shadowOpacity = 0.42
        glow.shadowRadius = 22
        accent.strokeColor = accentColor.cgColor

        let label = cursor.label.uppercased()
        let labelWidth = max(64, min(140, label.count * 7 + 18))
        labelBackground.frame = CGRect(x: 18, y: 15, width: labelWidth, height: 22)
        labelBackground.backgroundColor = NSColor(calibratedWhite: 0.09, alpha: 0.92).cgColor
        labelBackground.borderColor = accentColor.withAlphaComponent(0.24).cgColor
        labelBackground.shadowColor = NSColor.black.withAlphaComponent(0.45).cgColor

        labelText.frame = CGRect(x: 24, y: 20, width: labelWidth - 12, height: 12)
        labelText.string = label

        if cursor.pressed {
            pulse(color: accentColor)
        }

        CATransaction.commit()
    }

    func remove() {
        container.removeFromSuperlayer()
    }

    private func pulse(color: NSColor) {
        let ripple = CAShapeLayer()
        ripple.path = CGPath(ellipseIn: CGRect(x: -2, y: -2, width: 34, height: 34), transform: nil)
        ripple.position = CGPoint(x: 2, y: 2)
        ripple.fillColor = nil
        ripple.strokeColor = color.withAlphaComponent(0.42).cgColor
        ripple.lineWidth = 1.25
        container.addSublayer(ripple)

        let scale = CABasicAnimation(keyPath: "transform.scale")
        scale.fromValue = 0.35
        scale.toValue = 1.0

        let fade = CABasicAnimation(keyPath: "opacity")
        fade.fromValue = 0.9
        fade.toValue = 0.0

        let group = CAAnimationGroup()
        group.animations = [scale, fade]
        group.duration = 0.42
        group.timingFunction = CAMediaTimingFunction(name: .easeOut)
        group.isRemovedOnCompletion = true
        ripple.add(group, forKey: "ripple")

        DispatchQueue.main.asyncAfter(deadline: .now() + 0.45) {
            ripple.removeFromSuperlayer()
        }
    }

    private static func cursorPath() -> NSBezierPath {
        let path = NSBezierPath()
        path.move(to: CGPoint(x: 3, y: 2.3))
        path.line(to: CGPoint(x: 18.8, y: 17))
        path.line(to: CGPoint(x: 17.94, y: 19.67))
        path.line(to: CGPoint(x: 11.84, y: 19.67))
        path.line(to: CGPoint(x: 15.32, y: 27.85))
        path.curve(to: CGPoint(x: 14.42, y: 30.08), controlPoint1: CGPoint(x: 15.63, y: 28.59), controlPoint2: CGPoint(x: 15.31, y: 29.39))
        path.line(to: CGPoint(x: 12.97, y: 30.66))
        path.curve(to: CGPoint(x: 10.75, y: 29.74), controlPoint1: CGPoint(x: 12.12, y: 31.0), controlPoint2: CGPoint(x: 11.31, y: 30.67))
        path.line(to: CGPoint(x: 7.35, y: 21.67))
        path.line(to: CGPoint(x: 4.72, y: 21.67))
        path.curve(to: CGPoint(x: 3, y: 19.89), controlPoint1: CGPoint(x: 3.77, y: 21.67), controlPoint2: CGPoint(x: 3, y: 20.87))
        path.close()
        return path
    }

    private static func accentPath() -> NSBezierPath {
        let path = NSBezierPath()
        path.move(to: CGPoint(x: 11.3, y: 18.6))
        path.line(to: CGPoint(x: 14.16, y: 25.42))
        return path
    }
}

private final class OverlayRootView: NSView {
    private var cursorLayers: [String: CursorLayerBundle] = [:]

    override var isFlipped: Bool {
        true
    }

    override func viewDidMoveToWindow() {
        super.viewDidMoveToWindow()
        wantsLayer = true
        layer?.backgroundColor = NSColor.clear.cgColor
    }

    func apply(cursors: [OverlayCursorPayload]) {
        let nextIds = Set(cursors.map(\.peerId))

        for (peerId, bundle) in cursorLayers where !nextIds.contains(peerId) {
            bundle.remove()
            cursorLayers.removeValue(forKey: peerId)
        }

        for cursor in cursors {
            let bundle = cursorLayers[cursor.peerId] ?? {
                let created = CursorLayerBundle()
                layer?.addSublayer(created.container)
                cursorLayers[cursor.peerId] = created
                return created
            }()

            bundle.apply(cursor: cursor, in: bounds)
        }
    }
}

private final class OverlayController {
    static let shared = OverlayController()

    private var window: NSWindow?
    private var rootView: OverlayRootView?

    func apply(state: OverlayStatePayload) -> Bool {
        var result = false
        DispatchQueue.main.sync {
            result = applyOnMain(state: state)
        }
        return result
    }

    func hide() {
        DispatchQueue.main.async {
            self.window?.orderOut(nil)
        }
    }

    private func applyOnMain(state: OverlayStatePayload) -> Bool {
        guard state.enabled else {
            window?.orderOut(nil)
            return true
        }

        guard let screen = NSScreen.main else {
            return false
        }

        let frame = screen.frame
        let window = ensureWindow(frame: frame)
        window.setFrame(frame, display: true)
        rootView?.frame = CGRect(origin: .zero, size: frame.size)
        rootView?.apply(cursors: state.cursors)
        window.orderFrontRegardless()
        return true
    }

    private func ensureWindow(frame: CGRect) -> NSWindow {
        if let window, let rootView {
            rootView.frame = CGRect(origin: .zero, size: frame.size)
            return window
        }

        let window = NSWindow(
            contentRect: frame,
            styleMask: .borderless,
            backing: .buffered,
            defer: false
        )
        window.backgroundColor = .clear
        window.isOpaque = false
        window.hasShadow = false
        window.level = .screenSaver
        window.ignoresMouseEvents = true
        window.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary, .ignoresCycle, .stationary]

        let rootView = OverlayRootView(frame: CGRect(origin: .zero, size: frame.size))
        window.contentView = rootView

        self.window = window
        self.rootView = rootView
        return window
    }
}

@_cdecl("deskra_overlay_available")
public func deskra_overlay_available() -> Int32 {
    1
}

@_cdecl("deskra_overlay_apply_state")
public func deskra_overlay_apply_state(_ jsonPointer: UnsafePointer<CChar>?) -> Int32 {
    guard let jsonPointer else {
        return 0
    }

    let jsonString = String(cString: jsonPointer)
    guard let data = jsonString.data(using: .utf8) else {
        return 0
    }

    do {
        let payload = try JSONDecoder().decode(OverlayStatePayload.self, from: data)
        return OverlayController.shared.apply(state: payload) ? 1 : 0
    } catch {
        fputs("Deskra overlay decode failed: \(error)\n", stderr)
        return 0
    }
}

@_cdecl("deskra_overlay_hide")
public func deskra_overlay_hide() {
    OverlayController.shared.hide()
}
