import Foundation
import XCTest
@testable import StudioEngine

final class StudioTests: XCTestCase {
    func testGaugeAdjustmentAndWidthBasis() throws {
        let original = try Gauge(stitches: 20, rows: 28, widthCM: 10, heightCM: 10)
        let actual = try Gauge(stitches: 23, rows: 30, widthCM: 10, heightCM: 10)
        let adjusted = try SizingResult.adjust(stitches: 180, rows: 84, original: original, actual: actual,
                                               basis: .fullCircumference, stitchRule: .init(multiple: 4))
        XCTAssertEqual(adjusted.stitches, 208)
        XCTAssertEqual(adjusted.rows, 90)
        XCTAssertEqual(adjusted.widthCM, 90.4347826, accuracy: 0.00001)
        XCTAssertEqual(adjusted.targetWidthCM, 90)
        let flat = try SizingResult.custom(widthCM: 45, heightCM: 30, gauge: actual, basis: .laidFlat,
                                           stitchRule: .init(multiple: 8, fixed: 2))
        XCTAssertEqual(flat.basis, .laidFlat)
        XCTAssertEqual(flat.stitches, 106)
        XCTAssertEqual(flat.alternateStitches, [98])
        XCTAssertThrowsError(try Gauge(stitches: 23, rows: 30, widthCM: 0, heightCM: 10))
        XCTAssertThrowsError(try RepeatConstraint(multiple: 8, fixed: 2, minimum: 4, maximum: 9).candidates(near: 6))
    }

    func testArbitraryGaugeImperialBlockingAndEase() throws {
        let before = Reading(stitches: 32, rows: 38, widthCM: 5 * 2.54, heightCM: 6 * 2.54)
        let after = Reading(stitches: 32, rows: 38, widthCM: 5.5 * 2.54, heightCM: 6.4 * 2.54)
        XCTAssertEqual(try before.gauge().stitchesPerCM * 10.16, 25.6, accuracy: 1e-7)
        XCTAssertLessThan(try after.gauge().stitchesPerCM, try before.gauge().stitchesPerCM)
        let gauge = try after.gauge()
        let positive = try SizingResult.custom(widthCM: 95 + 5, heightCM: 30, gauge: gauge,
                                               basis: .fullCircumference, stitchRule: .init())
        let negative = try SizingResult.custom(widthCM: 95 - 5, heightCM: 30, gauge: gauge,
                                               basis: .fullCircumference, stitchRule: .init())
        XCTAssertGreaterThan(positive.stitches, negative.stitches)
        XCTAssertThrowsError(try SizingResult.custom(widthCM: -1, heightCM: 5, gauge: gauge,
                                                     basis: .singlePanel, stitchRule: .init()))
    }

    func testLedgerReservationIdempotencyAndFrogging() throws {
        let lot = UUID(), first = UUID(), second = UUID()
        var ledger = Inventory()
        try ledger.post(.init(lotID: lot, action: .purchase, grams: 100, meters: 200))
        try ledger.reserve(lot: lot, project: first, grams: 60)
        try ledger.reserve(lot: lot, project: second, grams: 30)
        XCTAssertEqual(ledger.available(lot), 10)
        let use = StockEntry(lotID: lot, projectID: first, action: .consume, grams: -40, meters: -80)
        try ledger.post(use)
        try ledger.post(use)
        var changed = use
        changed.grams = -41
        XCTAssertThrowsError(try ledger.post(changed))
        XCTAssertEqual(ledger.physical(lot), 60)
        XCTAssertEqual(ledger.physicalMeters(lot), 120)
        XCTAssertEqual(ledger.reserved(lot), 50)
        XCTAssertThrowsError(try ledger.post(.init(lotID: lot, projectID: first, action: .consume, grams: -31)))
        try ledger.post(.init(lotID: lot, projectID: first, action: .frog, grams: 10, meters: 20))
        ledger.release(project: first)
        XCTAssertEqual(ledger.available(lot), 40)
        XCTAssertThrowsError(try ledger.post(.init(lotID: lot, action: .discard, grams: -100)))
        XCTAssertEqual(ledger.entries.count, 3)
    }

    func testTwoMaterialFinishAtomicityAndSnapshot() throws {
        var library = Library()
        var careA = CareProfile()
        careA.verification = .label
        careA.washMethods = [.hand, .machine]
        careA.drying = [.flat]
        careA.maxWashC = 30
        careA.source = "First skein label"
        var careB = careA
        careB.washMethods = [.hand]
        careB.maxWashC = 20
        careB.tumble = false
        careB.source = "Second skein label"
        try library.addLot(brand: "Brand A", product: YarnProduct(name: "Base A", care: careA),
                           color: "Gray", code: "", batch: "", location: "", grams: 100, photo: nil, notes: "")
        try library.addLot(brand: "Brand B", product: YarnProduct(name: "Base B", care: careB),
                           color: "Cream", code: "", batch: "", location: "", grams: 100, photo: nil, notes: "")
        let first = library.lots[0].id, second = library.lots[1].id
        var project = Project(name: "Two strands")
        project.lotIDs = [first, second]
        library.projects = [project]
        try library.record(lotID: first, projectID: project.id, action: .consume, grams: -30)
        try library.inventory.reserve(lot: second, project: project.id, grams: 40)
        XCTAssertThrowsError(try library.finish(projectID: project.id, additionalUse: [first: 10, second: 101]))
        XCTAssertEqual(library.inventory.physical(first), 70)
        XCTAssertTrue(library.finished.isEmpty)
        try library.finish(projectID: project.id, additionalUse: [first: 10, second: 41])
        XCTAssertThrowsError(try library.finish(projectID: project.id, additionalUse: [first: 10]))
        XCTAssertEqual(library.inventory.physical(first), 60)
        XCTAssertEqual(library.inventory.physical(second), 59)
        XCTAssertTrue(library.inventory.reservations.isEmpty)
        let snapshot = try XCTUnwrap(library.finished.first)
        XCTAssertEqual(snapshot.materials.map(\.grams).sorted(), [40, 41])
        XCTAssertEqual(snapshot.care.profile.washMethods, [.hand])
        XCTAssertEqual(snapshot.care.profile.maxWashC, 20)
        XCTAssertEqual(snapshot.care.profile.tumble, false)
        library.products[1].care = .init()
        XCTAssertEqual(library.finished[0].care.profile.maxWashC, 20)
        try library.validate()
    }

    func testCareConflictAndUnknown() {
        var first = CareProfile()
        first.verification = .manufacturer
        first.washMethods = [.machine]
        first.tumble = false
        first.bleach = true
        var second = CareProfile()
        second.verification = .label
        second.washMethods = [.hand]
        XCTAssertTrue(CareResult.combine([first, second]).warnings.contains("Verified washing rules conflict."))
        let incomplete = CareResult.combine([first, CareProfile()])
        XCTAssertNil(incomplete.profile.washMethods)
        XCTAssertNil(incomplete.profile.bleach)
        XCTAssertEqual(incomplete.profile.tumble, false)
        XCTAssertFalse(incomplete.warnings.isEmpty)
    }

    func testShapingRestrictionsAndYarnStrands() throws {
        let rows = try StudioMath.shape(start: 24, end: 30, rows: 11, change: 2, side: .right, symmetric: true)
        XCTAssertEqual(rows.map(\.row), [3, 7, 11])
        XCTAssertEqual(rows.map(\.total), [26, 28, 30])
        let decreases = try StudioMath.shape(start: 30, end: 26, rows: 10, change: 2, side: .wrong, allowed: [2, 8])
        XCTAssertEqual(decreases.map(\.row), [2, 8])
        XCTAssertEqual(decreases.map(\.change), [-2, -2])
        XCTAssertThrowsError(try StudioMath.shape(start: 23, end: 30, rows: 11, change: 2, side: .any))
        XCTAssertThrowsError(try StudioMath.shape(start: 24, end: 30, rows: 3, change: 2, side: .right))
        XCTAssertThrowsError(try StudioMath.shape(start: 24, end: 30, rows: 11, change: 2, side: .any, repeatRule: .init(multiple: 4)))
        let yarn = try StudioMath.yarn(skeinGrams: 100, skeinMeters: 250, pathMeters: 220, strands: 3)
        XCTAssertEqual(yarn.grams, 264)
        XCTAssertEqual(yarn.meters, 660)
        XCTAssertEqual(yarn.skeins, 3)
    }

    func testCounterAndBackupRoundTrip() throws {
        var library = Library()
        var pattern = PatternRecord(title: "Local PDF")
        pattern.pdf = Data([37, 80, 68, 70]); pattern.page = 2
        library.patterns = [pattern]
        var project = Project(name: "Sleeve")
        var section = ProjectSection(name: "First sleeve")
        section.counter.repeatLength = 8
        section.counter.set(8)
        XCTAssertEqual(section.counter.nextRow, 9)
        XCTAssertEqual(section.counter.repeatRow, 1)
        XCTAssertEqual(section.counter.completeRepeats, 1)
        section.counter.set(7)
        section.counter.undo()
        section.counter.redo()
        section.counter.set(0)
        section.counter.undo()
        project.sections = [section]; project.sectionID = section.id; project.patternID = pattern.id
        project.readerPage = 3
        library.projects = [project]
        let backup = try JSONEncoder().encode(library)
        var restored = try JSONDecoder().decode(Library.self, from: backup)
        try restored.validate()
        XCTAssertEqual(restored.patterns[0].pdf, pattern.pdf)
        XCTAssertEqual(restored.patterns[0].page, 2)
        XCTAssertEqual(restored.projects[0].readerPage, 3)
        XCTAssertEqual(restored.projects[0].sections[0].counter, section.counter)
        restored.patterns = []
        XCTAssertThrowsError(try restored.validate())
        restored.schema = 2
        XCTAssertThrowsError(try restored.validate())
    }
}
