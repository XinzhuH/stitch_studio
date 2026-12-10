import Foundation

public enum Verification: String, CaseIterable, Codable, Identifiable, Sendable {
    case unknown = "Unknown", guidance = "General fiber guidance", manufacturer = "Manufacturer verified"
    case label = "User label verified", confirmed = "User confirmed"
    public var id: Self { self }
    var verified: Bool { self != .unknown && self != .guidance }
}
public enum WashMethod: String, CaseIterable, Codable, Identifiable, Sendable {
    case hand = "Hand wash", machine = "Machine wash"
    public var id: Self { self }
}
public enum DryMethod: String, CaseIterable, Codable, Identifiable, Sendable {
    case flat = "Dry flat", line = "Line dry", tumble = "Tumble dry"
    public var id: Self { self }
}
public struct CareProfile: Codable, Equatable, Sendable {
    public var washMethods: Set<WashMethod>?
    public var maxWashC: Double?
    public var drying: Set<DryMethod>?
    public var bleach: Bool?
    public var tumble: Bool?
    public var iron: Bool?
    public var dryClean: Bool?
    public var source = ""
    public var notes = ""
    public var verification: Verification = .unknown
    public init() {}
}
public struct CareResult: Codable, Equatable, Sendable {
    public var profile: CareProfile
    public var warnings: [String]
    public var sources: [String]

    public static func combine(_ profiles: [CareProfile]) -> Self {
        let verified = profiles.filter { $0.verification.verified }
        func intersection<Value>(_ key: KeyPath<CareProfile, Set<Value>?>) -> Set<Value>? {
            let sets = verified.compactMap { $0[keyPath: key] }
            guard sets.count == profiles.count, let first = sets.first else { return nil }
            return sets.dropFirst().reduce(first) { $0.intersection($1) }
        }
        func permission(_ key: KeyPath<CareProfile, Bool?>) -> Bool? {
            let values = verified.compactMap { $0[keyPath: key] }
            if values.contains(false) { return false }
            return !values.isEmpty && values.count == profiles.count ? true : nil
        }
        var result = CareProfile()
        result.washMethods = intersection(\.washMethods)
        result.drying = intersection(\.drying)
        result.maxWashC = verified.compactMap(\.maxWashC).min()
        result.bleach = permission(\.bleach)
        result.tumble = permission(\.tumble)
        result.iron = permission(\.iron)
        result.dryClean = permission(\.dryClean)
        if result.tumble == false { result.drying?.remove(.tumble) }
        var warnings: [String] = []
        let knownWash = verified.compactMap(\.washMethods)
        if let first = knownWash.first, knownWash.dropFirst().reduce(first, { $0.intersection($1) }).isEmpty {
            warnings.append("Verified washing rules conflict.")
        }
        let knownDrying = verified.compactMap { profile -> Set<DryMethod>? in
            guard var methods = profile.drying else { return nil }
            if result.tumble == false { methods.remove(.tumble) }
            return methods
        }
        if let first = knownDrying.first, knownDrying.dropFirst().reduce(first, { $0.intersection($1) }).isEmpty {
            warnings.append("Verified drying rules conflict.")
        }
        if profiles.isEmpty || verified.count != profiles.count || result.washMethods == nil || result.drying == nil ||
            verified.compactMap(\.maxWashC).count != profiles.count {
            warnings.append("Some material care details are unknown. Check the original labels before washing.")
        }
        return Self(profile: result, warnings: warnings,
                    sources: Array(Set(verified.map(\.source).filter { !$0.isEmpty })).sorted())
    }
}
public struct CounterEvent: Codable, Equatable, Sendable {
    public let before: Int
    public let after: Int
    public let at: Date
}
public struct RowCounter: Codable, Equatable, Sendable {
    public private(set) var completed = 0
    public private(set) var undoStack: [Int] = []
    public private(set) var redoStack: [Int] = []
    public private(set) var history: [CounterEvent] = []
    public var repeatLength = 1
    public var nextRow: Int { completed + 1 }
    public var repeatRow: Int { completed % max(1, repeatLength) + 1 }
    public var completeRepeats: Int { completed / max(1, repeatLength) }
    public init() {}
    public mutating func set(_ value: Int) {
        guard (0...1_000_000).contains(value), value != completed else { return }
        undoStack.append(completed)
        redoStack.removeAll()
        apply(value)
    }
    public mutating func undo() {
        guard let value = undoStack.popLast() else { return }
        redoStack.append(completed)
        apply(value)
    }
    public mutating func redo() {
        guard let value = redoStack.popLast() else { return }
        undoStack.append(completed)
        apply(value)
    }
    func validate() throws {
        let isRow: (Int) -> Bool = { (0...1_000_000).contains($0) }
        guard isRow(completed), undoStack.allSatisfy(isRow), redoStack.allSatisfy(isRow),
              history.allSatisfy({ isRow($0.before) && isRow($0.after) }),
              (1...1_000_000).contains(repeatLength) else {
            throw StudioError.invalid("Backup contains an invalid row counter.")
        }
    }
    private mutating func apply(_ value: Int) {
        history.append(CounterEvent(before: completed, after: value, at: Date()))
        completed = value
    }
}
