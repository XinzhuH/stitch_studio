import Foundation

public enum StudioError: LocalizedError {
    case invalid(String)
    public var errorDescription: String? {
        switch self { case .invalid(let message): message }
    }
}

public struct Gauge: Codable, Equatable, Sendable {
    public let stitchesPerCM: Double
    public let rowsPerCM: Double

    public init(stitches: Double, rows: Double, widthCM: Double, heightCM: Double) throws {
        let stitchGauge = stitches / widthCM
        let rowGauge = rows / heightCM
        guard [stitches, rows, widthCM, heightCM, stitchGauge, rowGauge].allSatisfy({ $0.isFinite && $0 > 0 }) else {
            throw StudioError.invalid("Gauge measurements must be finite and positive.")
        }
        stitchesPerCM = stitchGauge
        rowsPerCM = rowGauge
    }
}

public enum WidthBasis: String, CaseIterable, Codable, Identifiable, Sendable {
    case laidFlat = "Laid-flat width"
    case fullCircumference = "Full circumference"
    case singlePanel = "Single panel"
    case singleSleeve = "Single sleeve circumference"
    public var id: Self { self }
}

public struct RepeatConstraint: Codable, Equatable, Sendable {
    public var multiple: Int
    public var fixed: Int
    public var minimum: Int
    public var maximum: Int

    public init(multiple: Int = 1, fixed: Int = 0, minimum: Int = 1, maximum: Int = 100_000) {
        self.multiple = multiple
        self.fixed = fixed
        self.minimum = minimum
        self.maximum = maximum
    }

    public func candidates(near raw: Double) throws -> [Int] {
        guard raw.isFinite, raw > 0, (1...100_000).contains(multiple),
              (0...100_000).contains(fixed), (1...100_000).contains(minimum),
              (minimum...100_000).contains(maximum), fixed <= maximum else {
            throw StudioError.invalid("Check count and repeat constraints.")
        }
        let low = max(0, (minimum - fixed + multiple - 1) / multiple)
        let high = (maximum - fixed) / multiple
        guard low <= high else { throw StudioError.invalid("No count satisfies the repeat and bounds.") }
        let center = min(Double(high), max(Double(low), (raw - Double(fixed)) / Double(multiple)))
        return Set([Int(center.rounded(.down)), Int(center.rounded(.up))])
            .map { fixed + $0 * multiple }
            .sorted {
                let lhs = abs(Double($0) - raw)
                let rhs = abs(Double($1) - raw)
                return lhs == rhs ? $0 < $1 : lhs < rhs
            }
    }
}

public struct SizingResult: Codable, Equatable, Sendable {
    public let basis: WidthBasis
    public let targetWidthCM: Double
    public let targetHeightCM: Double
    public let stitches: Int
    public let rows: Int
    public let alternateStitches: [Int]
    public let widthCM: Double
    public let heightCM: Double
    public var widthErrorCM: Double { widthCM - targetWidthCM }
    public var heightErrorCM: Double { heightCM - targetHeightCM }

    public static func custom(widthCM: Double, heightCM: Double, gauge: Gauge, basis: WidthBasis,
                              stitchRule: RepeatConstraint, rowRule: RepeatConstraint = .init()) throws -> Self {
        let candidates = try stitchRule.candidates(near: widthCM * gauge.stitchesPerCM)
        let stitches = candidates[0]
        let rows = try rowRule.candidates(near: heightCM * gauge.rowsPerCM)[0]
        return Self(basis: basis, targetWidthCM: widthCM, targetHeightCM: heightCM, stitches: stitches,
                    rows: rows, alternateStitches: Array(candidates.dropFirst()),
                    widthCM: Double(stitches) / gauge.stitchesPerCM, heightCM: Double(rows) / gauge.rowsPerCM)
    }

    public static func adjust(stitches: Int, rows: Int, original: Gauge, actual: Gauge, basis: WidthBasis,
                              stitchRule: RepeatConstraint, rowRule: RepeatConstraint = .init()) throws -> Self {
        try custom(widthCM: Double(stitches) / original.stitchesPerCM, heightCM: Double(rows) / original.rowsPerCM,
                   gauge: actual, basis: basis, stitchRule: stitchRule, rowRule: rowRule)
    }
}

public struct ShapingEvent: Equatable, Sendable {
    public let row: Int
    public let change: Int
    public let total: Int
}
public enum RowSide: String, CaseIterable, Identifiable, Sendable {
    case any = "Any row", right = "Right side", wrong = "Wrong side"
    public var id: Self { self }
}
public enum StudioMath {
    public static func shape(start: Int, end: Int, rows: Int, change: Int, side: RowSide,
                             allowed: Set<Int>? = nil, symmetric: Bool = false,
                             repeatRule: RepeatConstraint? = nil) throws -> [ShapingEvent] {
        guard [start, end, rows, change].allSatisfy({ (1...100_000).contains($0) }),
              abs(end - start) % change == 0, !symmetric || change.isMultiple(of: 2) else {
            throw StudioError.invalid("The stitch difference, event size or symmetry is incompatible.")
        }
        let count = abs(end - start) / change
        guard count > 0 else { return [] }
        let viable = (1...rows).filter { row in
            (allowed?.contains(row) ?? true) &&
            (side == .any || (side == .right) == !row.isMultiple(of: 2))
        }
        guard viable.count >= count else { throw StudioError.invalid("There are too few permitted shaping rows.") }
        let delta = end > start ? change : -change
        return try (1...count).map { index in
            let total = start + index * delta
            if let repeatRule, try repeatRule.candidates(near: Double(total)).first != total {
                throw StudioError.invalid("A shaping event breaks the required repeat.")
            }
            let slot = (2 * index - 1) * viable.count / (2 * count)
            return ShapingEvent(row: viable[slot], change: delta, total: total)
        }
    }

    public static func yarn(skeinGrams: Double, skeinMeters: Double, pathMeters: Double,
                            strands: Int = 1) throws -> (grams: Double, meters: Double, skeins: Int) {
        let meters = pathMeters * Double(strands)
        let grams = meters / skeinMeters * skeinGrams
        let balls = ceil(meters / skeinMeters)
        guard [skeinGrams, skeinMeters, meters, grams].allSatisfy({ $0.isFinite && $0 > 0 }),
              (1...100).contains(strands), balls <= 1_000_000 else {
            throw StudioError.invalid("Enter positive yarn quantities within range.")
        }
        return (grams, meters, Int(balls))
    }
}
