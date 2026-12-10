import Foundation

struct Brand: Codable, Identifiable {
    var id = UUID()
    var name: String
}
struct Fiber: Codable, Identifiable {
    var id = UUID()
    var name: String
    var percentage: Double?
}
struct YarnProduct: Codable, Identifiable {
    var id = UUID()
    var brandID: UUID?
    var name: String
    var weight = ""
    var fibers: [Fiber] = []
    var skeinGrams: Double?
    var skeinMeters: Double?
    var source: URL?
    var retrievedAt: Date?
    var care = CareProfile()
}
struct Colorway: Codable, Identifiable {
    var id = UUID()
    var productID: UUID
    var name: String
    var code = ""
}
struct YarnLot: Codable, Identifiable {
    var id = UUID()
    var productID: UUID
    var colorID: UUID
    var batch = ""
    var location = ""
    var notes = ""
    var photo: Data?
    var created = Date()
}
struct PatternRecord: Codable, Identifiable {
    var id = UUID()
    var title: String
    var designer = ""
    var craft = Craft.knitting
    var notes = ""
    var source: URL?
    var filename: String?
    var pdf: Data?
    var page = 0
    var created = Date()
}
enum Craft: String, CaseIterable, Codable, Identifiable {
    case knitting = "Knitting", crochet = "Crochet"
    var id: Self { self }
}
enum ProjectStatus: String, CaseIterable, Codable, Identifiable {
    case planned = "Planned", swatching = "Swatching", active = "In progress", hold = "On hold"
    case blocking = "Blocking", finished = "Finished", frogged = "Frogged", archived = "Archived"
    var id: Self { self }
    var editable: Bool { self != .finished && self != .frogged && self != .archived }
}
struct ProjectSection: Codable, Identifiable {
    var id = UUID()
    var name: String
    var expectedRows: Int?
    var expectedStitches: Int?
    var done = false
    var notes = ""
    var counter = RowCounter()
}
struct Project: Codable, Identifiable {
    var id = UUID()
    var name: String
    var patternID: UUID?
    var craft = Craft.knitting
    var status = ProjectStatus.planned
    var notes = ""
    var sections: [ProjectSection] = []
    var sectionID: UUID?
    var swatchID: UUID?
    var measurementID: UUID?
    var lotIDs: [UUID] = []
    var sizing: SizingResult?
    var readerPage = 0
    var created = Date()
    var modified = Date()
    var completed: Date?
    var photo: Data?
}
struct Reading: Codable {
    var stitches: Double
    var rows: Double
    var widthCM: Double
    var heightCM: Double
    func gauge() throws -> Gauge {
        try Gauge(stitches: stitches, rows: rows, widthCM: widthCM, heightCM: heightCM)
    }
}
struct Swatch: Codable, Identifiable {
    var id = UUID()
    var name: String
    var lotID: UUID?
    var needleMM: Double?
    var stitchPattern = ""
    var inRound = false
    var strands = 1
    var before: Reading
    var after: Reading?
    var notes = ""
    var photo: Data?
    var date = Date()
}
struct Measurement: Codable, Identifiable {
    var id = UUID()
    var key: String
    var cm: Double
    var notes = ""
    var date = Date()
}
struct MeasurementProfile: Codable, Identifiable {
    var id = UUID()
    var name: String
    var history: [Measurement] = []
}
struct UsedMaterial: Codable, Identifiable {
    var id: UUID
    var name: String
    var grams: Double
    var fibers: [Fiber]
    var care: CareProfile
}
struct FinishedObject: Codable, Identifiable {
    var id = UUID()
    var projectID: UUID
    var name: String
    var patternTitle: String?
    var sizing: SizingResult?
    var date: Date
    var materials: [UsedMaterial]
    var care: CareResult
    var photo: Data?
}
struct Library: Codable {
    var schema = 1
    var brands: [Brand] = []
    var products: [YarnProduct] = []
    var colors: [Colorway] = []
    var lots: [YarnLot] = []
    var inventory = Inventory()
    var patterns: [PatternRecord] = []
    var projects: [Project] = []
    var swatches: [Swatch] = []
    var people: [MeasurementProfile] = []
    var finished: [FinishedObject] = []
    var counter = RowCounter()

    mutating func visitAssets(_ visit: (String, inout Data?) -> Void) {
        for i in patterns.indices {
            let key = "pattern/" + patterns[i].id.uuidString
            visit(key, &patterns[i].pdf)
        }
        for i in projects.indices {
            let key = "project/" + projects[i].id.uuidString
            visit(key, &projects[i].photo)
        }
        for i in lots.indices {
            let key = "lot/" + lots[i].id.uuidString
            visit(key, &lots[i].photo)
        }
        for i in swatches.indices {
            let key = "swatch/" + swatches[i].id.uuidString
            visit(key, &swatches[i].photo)
        }
        for i in finished.indices {
            let key = "finished/" + finished[i].id.uuidString
            visit(key, &finished[i].photo)
        }
    }

    static func example() throws -> Library {
        var library = Library()
        var care = CareProfile()
        care.verification = .guidance
        care.source = "Fictional sample"
        try library.addLot(brand: "Sample yarn", product: YarnProduct(name: "Practice DK", weight: "DK",
                                                                    skeinGrams: 50, skeinMeters: 125, care: care),
                           color: "Oat", code: "S01", batch: "Sample", location: "Practice basket",
                           grams: 150, photo: nil, notes: "For exploring the workflow.")
        guard let lot = library.lots.first else { return library }
        let pattern = PatternRecord(title: "Practice scarf", notes: "Work a rectangular swatch to try the row counter.")
        let swatch = Swatch(name: "Practice gauge", lotID: lot.id, stitchPattern: "Garter",
                            before: Reading(stitches: 24, rows: 32, widthCM: 12, heightCM: 12))
        var project = Project(name: "Practice scarf", patternID: pattern.id, status: .active)
        let section = ProjectSection(name: "Scarf body", expectedRows: 150)
        project.sections = [section]; project.sectionID = section.id; project.lotIDs = [lot.id]; project.swatchID = swatch.id
        library.patterns = [pattern]; library.swatches = [swatch]; library.projects = [project]
        try library.inventory.reserve(lot: lot.id, project: project.id, grams: 80)
        return library
    }

    func label(_ id: UUID) -> String {
        guard let lot = lots.first(where: { $0.id == id }),
              let product = products.first(where: { $0.id == lot.productID }) else { return "Yarn" }
        let brand = brands.first { $0.id == product.brandID }?.name
        let color = colors.first { $0.id == lot.colorID }?.name
        return [brand, product.name, color].compactMap { $0 }.joined(separator: " · ")
    }

    mutating func addLot(brand: String, product draft: YarnProduct, color: String, code: String,
                         batch: String, location: String, grams: Double, photo: Data?, notes: String) throws {
        var updated = self
        var product = draft
        if !brand.isEmpty {
            let existing = brands.first { $0.name.caseInsensitiveCompare(brand) == .orderedSame }
            let record = existing ?? Brand(name: brand)
            if existing == nil { updated.brands.append(record) }
            product.brandID = record.id
        }
        if let existing = products.first(where: { $0.brandID == product.brandID && $0.name.caseInsensitiveCompare(product.name) == .orderedSame }) {
            product = existing
        } else {
            updated.products.append(product)
        }
        let existingColor = colors.first {
            $0.productID == product.id && $0.name.caseInsensitiveCompare(color) == .orderedSame && $0.code == code
        }
        let shade = existingColor ?? Colorway(productID: product.id, name: color, code: code)
        if existingColor == nil { updated.colors.append(shade) }
        let lot = YarnLot(productID: product.id, colorID: shade.id, batch: batch, location: location, notes: notes, photo: photo)
        let meters = product.skeinGrams.flatMap { weight in product.skeinMeters.map { grams / weight * $0 } }
        try updated.inventory.post(.init(lotID: lot.id, action: .purchase, grams: grams, meters: meters))
        updated.lots.append(lot)
        self = updated
    }

    mutating func finish(projectID: UUID, additionalUse: [UUID: Double]) throws {
        guard let index = projects.firstIndex(where: { $0.id == projectID }),
              projects[index].status.editable,
              !finished.contains(where: { $0.projectID == projectID }) else {
            throw StudioError.invalid("This project cannot be completed again.")
        }
        var updated = self
        let project = projects[index]
        for (lotID, amount) in additionalUse {
            guard project.lotIDs.contains(lotID), amount.isFinite, amount >= 0 else {
                throw StudioError.invalid("Check the additional yarn used.")
            }
            if amount > 0 { try updated.record(lotID: lotID, projectID: projectID, action: .consume, grams: -amount) }
        }
        let transactions = updated.inventory.entries.filter { $0.projectID == projectID }
        let materialIDs = Set(transactions.map(\.lotID))
        let materials = try materialIDs.compactMap { lotID -> UsedMaterial? in
            let grams = transactions.filter { $0.lotID == lotID }.reduce(0) { total, entry in
                switch entry.action {
                case .consume, .frog, .returned: total - entry.grams
                default: total
                }
            }
            guard grams > 1e-8 else { return nil }
            guard let lot = lots.first(where: { $0.id == lotID }),
                  let product = products.first(where: { $0.id == lot.productID }) else {
                throw StudioError.invalid("A consumed yarn is missing.")
            }
            return UsedMaterial(id: lotID, name: label(lotID), grams: grams, fibers: product.fibers, care: product.care)
        }.sorted { $0.name < $1.name }
        let now = Date()
        let title = patterns.first { $0.id == project.patternID }?.title
        updated.finished.append(FinishedObject(projectID: projectID, name: project.name, patternTitle: title,
                                               sizing: project.sizing, date: now, materials: materials,
                                               care: CareResult.combine(materials.map(\.care)), photo: project.photo))
        updated.projects[index].status = .finished
        updated.projects[index].completed = now
        updated.projects[index].modified = now
        updated.inventory.release(project: projectID)
        self = updated
    }

    mutating func record(lotID: UUID, projectID: UUID?, action: StockAction, grams: Double) throws {
        guard let lot = lots.first(where: { $0.id == lotID }), let product = products.first(where: { $0.id == lot.productID }) else {
            throw StudioError.invalid("Select an existing yarn lot.")
        }
        if let projectID {
            guard projects.contains(where: { $0.id == projectID && $0.status.editable && $0.lotIDs.contains(lotID) }) else {
                throw StudioError.invalid("Assign this yarn to an active project first.")
            }
            if action == .frog || action == .returned {
                let net = inventory.entries.filter { $0.lotID == lotID && $0.projectID == projectID }.reduce(0) { $0 - $1.grams }
                guard grams <= net + 1e-8 else { throw StudioError.invalid("The return exceeds recorded use.") }
            }
        }
        let meters = product.skeinGrams.flatMap { weight in product.skeinMeters.map { grams / weight * $0 } }
        try inventory.post(StockEntry(lotID: lotID, projectID: projectID, action: action, grams: grams, meters: meters))
    }

    mutating func removeLot(_ id: UUID) throws {
        guard !projects.contains(where: { $0.lotIDs.contains(id) }),
              !swatches.contains(where: { $0.lotID == id }),
              !inventory.entries.contains(where: { $0.lotID == id && $0.projectID != nil }) else {
            throw StudioError.invalid("This lot is part of a project or swatch.")
        }
        inventory.removeLot(id)
        lots.removeAll { $0.id == id }
    }

    func validate() throws {
        guard schema == 1 else { throw StudioError.invalid("Unsupported backup version.") }
        func ids<T: Identifiable>(_ records: [T]) throws -> Set<UUID> where T.ID == UUID {
            let values = Set(records.map(\.id))
            guard values.count == records.count else { throw StudioError.invalid("Backup contains duplicate identities.") }
            return values
        }
        let brands = try ids(brands), products = try ids(products), colors = try ids(colors), lots = try ids(lots)
        let projects = try ids(projects), patterns = try ids(patterns), swatches = try ids(swatches), people = try ids(people)
        _ = try ids(finished)
        _ = try ids(inventory.entries)
        _ = try ids(inventory.reservations)
        let positive: (Double?) -> Bool = { $0.map { $0.isFinite && $0 > 0 } ?? true }
        let colorOwners = Dictionary(uniqueKeysWithValues: self.colors.map { ($0.id, $0.productID) })
        guard self.products.allSatisfy({ ($0.brandID.map(brands.contains) ?? true) && positive($0.skeinGrams) && positive($0.skeinMeters) }),
              self.colors.allSatisfy({ products.contains($0.productID) }),
              self.lots.allSatisfy({ products.contains($0.productID) && colors.contains($0.colorID) && colorOwners[$0.colorID] == $0.productID }),
              self.patterns.allSatisfy({ $0.page >= 0 }),
              self.swatches.allSatisfy({ $0.lotID.map(lots.contains) ?? true }),
              self.finished.allSatisfy({ projects.contains($0.projectID) }),
              inventory.entries.allSatisfy({ lots.contains($0.lotID) && ($0.projectID.map(projects.contains) ?? true) }),
              inventory.reservations.allSatisfy({ lots.contains($0.lotID) && projects.contains($0.projectID) &&
                  $0.grams.isFinite && $0.grams > 0 }) else {
            throw StudioError.invalid("Backup has broken relationships or invalid measurements.")
        }
        let projectRecords = Dictionary(uniqueKeysWithValues: self.projects.map { ($0.id, $0) })
        var reservationLots: [UUID: Set<UUID>] = [:]
        for reservation in inventory.reservations {
            guard let project = projectRecords[reservation.projectID], project.status.editable,
                  project.lotIDs.contains(reservation.lotID),
                  !reservationLots[reservation.projectID, default: []].contains(reservation.lotID) else {
                throw StudioError.invalid("Backup contains an invalid project reservation.")
            }
            reservationLots[reservation.projectID, default: []].insert(reservation.lotID)
        }
        guard Set(finished.map(\.projectID)).count == finished.count,
              finished.allSatisfy({ projectRecords[$0.projectID]?.status == .finished }),
              self.people.flatMap(\.history).allSatisfy({ $0.cm.isFinite && $0.cm > 0 }) else {
            throw StudioError.invalid("Backup contains invalid snapshots or measurements.")
        }
        for swatch in self.swatches {
            _ = try swatch.before.gauge()
            _ = try swatch.after?.gauge()
        }
        for project in self.projects {
            let sections = try ids(project.sections)
            guard (project.patternID.map(patterns.contains) ?? true), (project.swatchID.map(swatches.contains) ?? true),
                  (project.measurementID.map(people.contains) ?? true), project.lotIDs.allSatisfy(lots.contains),
                  Set(project.lotIDs).count == project.lotIDs.count,
                  (project.sectionID.map(sections.contains) ?? true), project.readerPage >= 0 else {
                throw StudioError.invalid("Backup has broken project relationships.")
            }
        }
        for lot in lots {
            guard inventory.physical(lot).isFinite, inventory.physical(lot) >= inventory.reserved(lot) - 1e-8 else {
                throw StudioError.invalid("Backup contains invalid stock.")
            }
        }
        var ledger = Inventory()
        for entry in inventory.entries { try ledger.post(entry) }
        try counter.validate()
        for project in self.projects {
            for section in project.sections { try section.counter.validate() }
        }
    }
}
