import Foundation

public enum StockAction: String, Codable, CaseIterable, Identifiable, Sendable {
    case purchase, consume, returned, frog, gift, discard, adjustment
    public var id: Self { self }
}
public struct StockEntry: Codable, Identifiable, Equatable, Sendable {
    public var id = UUID()
    public var lotID: UUID
    public var projectID: UUID?
    public var action: StockAction
    public var grams: Double
    public var meters: Double?
    public var date = Date()

    public init(id: UUID = UUID(), lotID: UUID, projectID: UUID? = nil, action: StockAction,
                grams: Double, meters: Double? = nil) {
        self.id = id
        self.lotID = lotID
        self.projectID = projectID
        self.action = action
        self.grams = grams
        self.meters = meters
    }
}
public struct Reservation: Codable, Identifiable, Equatable, Sendable {
    public var id = UUID()
    public var lotID: UUID
    public var projectID: UUID
    public var grams: Double
    public init(lotID: UUID, projectID: UUID, grams: Double) {
        self.lotID = lotID
        self.projectID = projectID
        self.grams = grams
    }
}
public struct Inventory: Codable, Equatable, Sendable {
    public private(set) var entries: [StockEntry] = []
    public private(set) var reservations: [Reservation] = []
    public init() {}

    public func physical(_ lot: UUID) -> Double {
        entries.lazy.filter { $0.lotID == lot }.reduce(0) { $0 + $1.grams }
    }
    public func physicalMeters(_ lot: UUID) -> Double? {
        let relevant = entries.filter { $0.lotID == lot }
        guard !relevant.isEmpty, relevant.allSatisfy({ $0.meters != nil }) else { return nil }
        return relevant.compactMap(\.meters).reduce(0, +)
    }
    public func reserved(_ lot: UUID, excluding project: UUID? = nil) -> Double {
        reservations.lazy.filter { $0.lotID == lot && $0.projectID != project }.reduce(0) { $0 + $1.grams }
    }
    public func available(_ lot: UUID) -> Double { max(0, physical(lot) - reserved(lot)) }

    public mutating func reserve(lot: UUID, project: UUID, grams: Double) throws {
        guard grams.isFinite, grams >= 0, grams <= physical(lot) - reserved(lot, excluding: project) + 1e-8 else {
            throw StudioError.invalid("The reservation exceeds available stock.")
        }
        reservations.removeAll { $0.lotID == lot && $0.projectID == project }
        if grams > 0 { reservations.append(Reservation(lotID: lot, projectID: project, grams: grams)) }
    }

    mutating func removeLot(_ lot: UUID) {
        entries.removeAll { $0.lotID == lot }
        reservations.removeAll { $0.lotID == lot }
    }

    public mutating func release(project: UUID) { reservations.removeAll { $0.projectID == project } }

    public mutating func post(_ entry: StockEntry) throws {
        if let existing = entries.first(where: { $0.id == entry.id }) {
            guard existing == entry else { throw StudioError.invalid("This inventory operation ID already exists.") }
            return
        }
        let outgoing: Set<StockAction> = [.consume, .gift, .discard]
        let validSign = entry.action == .adjustment || (outgoing.contains(entry.action) == (entry.grams < 0))
        let updated = physical(entry.lotID) + entry.grams
        let heldByOthers = reserved(entry.lotID, excluding: entry.action == .consume ? entry.projectID : nil)
        guard entry.grams.isFinite, entry.grams != 0, validSign, updated.isFinite, updated >= heldByOthers - 1e-8 else {
            throw StudioError.invalid("This transaction would overdraw stock or use another project's reservation.")
        }
        if let meters = entry.meters {
            let next = (physicalMeters(entry.lotID) ?? 0) + meters
            guard meters.isFinite, (meters > 0) == (entry.grams > 0), meters != 0,
                  next.isFinite, physicalMeters(entry.lotID) == nil || next >= -1e-8 else {
                throw StudioError.invalid("Check transaction length.")
            }
        }
        if entry.action == .consume, let project = entry.projectID,
           let index = reservations.firstIndex(where: { $0.lotID == entry.lotID && $0.projectID == project }) {
            reservations[index].grams += entry.grams
            if reservations[index].grams <= 1e-8 { reservations.remove(at: index) }
        }
        entries.append(entry)
    }
}
