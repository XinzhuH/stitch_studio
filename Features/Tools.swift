import SwiftUI
import UIKit

struct ToolsView: View {
    var body: some View {
        StudioPage(title: String(localized: "Knitting tools")) {
            NavigationLink { StandaloneCounter() } label: { StudioTile(title: "Row counter", detail: "Track completed rows and repeats", symbol: "number") }
            NavigationLink { SizingTool() } label: { StudioTile(title: "Gauge & sizing", detail: "Adapt counts and calculate dimensions", symbol: "ruler") }
            NavigationLink { YarnTool() } label: { StudioTile(title: "Yarn calculator", detail: "Estimate weight and skeins", symbol: "scalemass") }
            NavigationLink { ShapingTool() } label: { StudioTile(title: "Increase & decrease", detail: "Plan shaping rows", symbol: "arrow.left.and.right") }
            NavigationLink { ScreenRuler() } label: { StudioTile(title: "Screen ruler", detail: "Calibrate with a physical reference", symbol: "ruler.fill") }
        }.buttonStyle(.plain)
    }
}

struct StandaloneCounter: View {
    @Environment(StudioStore.self) private var store
    var body: some View {
        StudioPage(title: "Row counter") {
            CounterPanel(counter: store.library.counter) { edit in store.change { edit(&$0.counter) } }
        }
    }
}
struct CounterPanel: View {
    @AppStorage("haptics") private var haptics = true
    var counter: RowCounter
    var change: ((inout RowCounter) -> Void) -> Void
    @State private var confirmReset = false
    @State private var setting = false
    @State private var manual: Int?
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text(counter.completed.formatted()).font(.system(.largeTitle, design: .serif)).monospacedDigit()
                .accessibilityLabel("\(counter.completed) completed rows")
            Text("Completed rows · Work row \(counter.nextRow)")
            Text("Repeat row \(counter.repeatRow) of \(counter.repeatLength) · \(counter.completeRepeats) complete")
                .font(.subheadline)
            Button {
                update { $0.set($0.completed + 1) }
            } label: {
                Label("Next row", systemImage: "plus").frame(maxWidth: .infinity, minHeight: 48)
            }.buttonStyle(.borderedProminent).disabled(counter.completed == 1_000_000)
            HStack {
                Button("−1") { update { $0.set($0.completed - 1) } }.disabled(counter.completed == 0).accessibilityLabel("Subtract a row")
                Spacer()
                Button("Undo", systemImage: "arrow.uturn.backward") { update { $0.undo() } }.disabled(counter.undoStack.isEmpty)
                Spacer()
                Button("Redo", systemImage: "arrow.uturn.forward") { update { $0.redo() } }.disabled(counter.redoStack.isEmpty)
            }.buttonStyle(.bordered)
            Stepper("Repeat every \(counter.repeatLength) rows",
                    value: Binding(get: { counter.repeatLength }, set: { n in change { $0.repeatLength = n } }), in: 1...1_000_000)
            HStack {
                Button("Set row count") { manual = counter.completed; setting = true }
                Spacer()
                Button("Reset", role: .destructive) { confirmReset = true }.disabled(counter.completed == 0)
            }
        }
        .padding(16).background(StudioStyle.soft, in: RoundedRectangle(cornerRadius: 18))
        .confirmationDialog("Reset completed rows to zero?", isPresented: $confirmReset, titleVisibility: .visible) {
            Button("Reset", role: .destructive) { update { $0.set(0) } }
        }
        .alert("Set completed rows", isPresented: $setting) {
            TextField("Completed rows", value: $manual, format: .number).keyboardType(.numberPad)
            Button("Cancel", role: .cancel) {}
            Button("Set") { if let manual { update { $0.set(manual) } } }
        }
    }
    private func update(_ edit: (inout RowCounter) -> Void) {
        change(edit)
        if haptics { UISelectionFeedbackGenerator().selectionChanged() }
    }
}

struct SizingSummary: View {
    @AppStorage("imperial") private var imperial = false
    let result: SizingResult
    var body: some View {
        let factor = imperial ? 2.54 : 1
        let unit = imperial ? "in" : "cm"
        let style = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...2))
        VStack(alignment: .leading, spacing: 8) {
            Text("\(result.stitches) stitches · \(result.rows) rows").font(.system(.title2, design: .serif))
            Text(result.basis.rawValue)
            Text("Estimated size \((result.widthCM / factor).formatted(style)) × \((result.heightCM / factor).formatted(style)) \(unit)")
            Text("Target difference \((result.widthErrorCM / factor).formatted(style)) × \((result.heightErrorCM / factor).formatted(style)) \(unit)")
                .foregroundStyle(StudioStyle.muted)
            if let alternate = result.alternateStitches.first { Text("Alternative repeat count: \(alternate) stitches") }
        }
    }
}
struct SizingTool: View {
    @Environment(StudioStore.self) private var store
    @AppStorage("imperial") private var imperial = false
    var projectID: UUID?
    @State private var adjustment = false
    @State private var swatchID: UUID?
    @State private var useBlocked = true
    @State private var stitches: Double?
    @State private var rows: Double?
    @State private var originalStitches: Double?
    @State private var originalRows: Double?
    @State private var originalCount: Int?
    @State private var originalRowCount: Int?
    @State private var width: Double?
    @State private var height: Double?
    @State private var ease: Double?
    @State private var bodySize = false
    @State private var multiple = 1
    @State private var fixed = 0
    @State private var rowMultiple = 1
    @State private var basis = WidthBasis.fullCircumference
    @State private var destination: UUID?
    @State private var saved = false
    private var factor: Double { imperial ? 2.54 : 1 }
    private var unit: String { imperial ? "in" : "cm" }
    private var span: Double { imperial ? 10.16 : 10 }
    private var gaugeLabel: String { imperial ? "4 in" : "10 cm" }

    var body: some View {
        Form {
            Picker("Mode", selection: $adjustment) {
                Text("Custom size").tag(false)
                Text("Adjust gauge").tag(true)
            }.pickerStyle(.segmented)
            Section("Actual gauge") {
                Picker("Swatch", selection: $swatchID) {
                    Text("Enter manually").tag(nil as UUID?)
                    ForEach(store.library.swatches) { Text($0.name).tag(Optional($0.id)) }
                }
                if let selected = store.library.swatches.first(where: { $0.id == swatchID }) {
                    if selected.after != nil { Toggle("Use blocked measurement", isOn: $useBlocked) }
                    Text("\(selected.stitchPattern.isEmpty ? "Swatch" : selected.stitchPattern) · \(selected.inRound ? "In the round" : "Flat") · \(selected.strands) strand(s)")
                } else {
                    NumberField(label: "Stitches per \(gaugeLabel)", value: $stitches)
                    NumberField(label: "Rows per \(gaugeLabel)", value: $rows)
                }
            }
            Section(adjustment ? "Original geometry" : "Target geometry") {
                Picker("Width basis", selection: $basis) { ForEach(WidthBasis.allCases) { Text($0.rawValue).tag($0) } }
                if adjustment {
                    NumberField(label: "Original stitches per \(gaugeLabel)", value: $originalStitches)
                    NumberField(label: "Original rows per \(gaugeLabel)", value: $originalRows)
                    TextField("Original stitch count", value: $originalCount, format: .number).keyboardType(.numberPad)
                    TextField("Original row count", value: $originalRowCount, format: .number).keyboardType(.numberPad)
                    Text("Use for linear sections with a known gauge. Complex construction requires section-specific calculations.")
                        .font(.footnote)
                } else {
                    Toggle("Start with body circumference + ease", isOn: $bodySize)
                    NumberField(label: bodySize ? "Body circumference (\(unit))" : "Finished width (\(unit))", value: $width)
                    if bodySize { NumberField(label: "Signed ease (\(unit))", value: $ease) }
                    NumberField(label: "Finished height (\(unit))", value: $height)
                }
            }
            Section("Repeat constraints") {
                TextField("Stitch multiple", value: $multiple, format: .number).keyboardType(.numberPad)
                TextField("Fixed stitches", value: $fixed, format: .number).keyboardType(.numberPad)
                TextField("Row multiple", value: $rowMultiple, format: .number).keyboardType(.numberPad)
            }
            Section("Result") {
                switch calculation {
                case .success(let value):
                    SizingSummary(result: value)
                    if adjustment, let gauge = try? actualGauge(), let originalCount, let originalRowCount {
                        let unadjustedWidth = Double(originalCount) / gauge.stitchesPerCM / factor
                        let unadjustedHeight = Double(originalRowCount) / gauge.rowsPerCM / factor
                        let precision = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...2))
                        Text("Without adjustment: \(unadjustedWidth.formatted(precision)) × \(unadjustedHeight.formatted(precision)) \(unit)")
                    }
                    Picker("Save to project", selection: $destination) {
                        Text("Choose project").tag(nil as UUID?)
                        ForEach(store.library.projects.filter { $0.status.editable }) { Text($0.name).tag(Optional($0.id)) }
                    }
                    Button("Save sizing to project") {
                        guard let destination else { return }
                        store.project(destination) {
                            guard $0.status.editable else { throw StudioError.invalid("Choose an editable project.") }
                            $0.sizing = value
                            if let swatchID { $0.swatchID = swatchID }
                        }
                        saved = store.error == nil
                    }.disabled(destination == nil)
                case .failure(let error):
                    Text(error.localizedDescription).foregroundStyle(StudioStyle.muted)
                }
            }
        }
        .navigationTitle("Gauge & sizing")
        .onAppear {
            destination = projectID
            swatchID = store.library.projects.first { $0.id == projectID }?.swatchID
        }
        .alert("Sizing saved", isPresented: $saved) { Button("OK") {} }
    }
    private func actualGauge() throws -> Gauge {
        if let sample = store.library.swatches.first(where: { $0.id == swatchID }) {
            return try (useBlocked ? sample.after ?? sample.before : sample.before).gauge()
        }
        return try Gauge(stitches: stitches ?? 0, rows: rows ?? 0, widthCM: span, heightCM: span)
    }

    private var calculation: Result<SizingResult, Error> {
        Result {
            let gauge = try actualGauge()
            let stitchRule = RepeatConstraint(multiple: multiple, fixed: fixed)
            let rowRule = RepeatConstraint(multiple: rowMultiple)
            if adjustment {
                let original = try Gauge(stitches: originalStitches ?? 0, rows: originalRows ?? 0, widthCM: span, heightCM: span)
                return try .adjust(stitches: originalCount ?? 0, rows: originalRowCount ?? 0, original: original,
                                   actual: gauge, basis: basis, stitchRule: stitchRule, rowRule: rowRule)
            }
            if bodySize && basis != .fullCircumference { throw StudioError.invalid("Choose full circumference when adding ease.") }
            guard let width, width > 0, let height else { throw StudioError.invalid("Enter the target dimensions.") }
            return try .custom(widthCM: (width + (bodySize ? ease ?? 0 : 0)) * factor, heightCM: height * factor,
                               gauge: gauge, basis: basis, stitchRule: stitchRule, rowRule: rowRule)
        }
    }
}
struct YarnTool: View {
    @State private var grams: Double?
    @State private var meters: Double?
    @State private var length: Double?
    @State private var strands = 1
    @State private var reverse = false
    @State private var yards = false
    var body: some View {
        Form {
            Section("Skein specifications") {
                NumberField(label: "Grams per skein", value: $grams)
                NumberField(label: "Meters per skein", value: $meters)
            }
            Section("Estimate") {
                Toggle("Start with weight", isOn: $reverse)
                Toggle("Show yards", isOn: $yards)
                NumberField(label: reverse ? "Total yarn weight (g)" : yards ? "Path length (yd)" : "Path length (m)", value: $length)
                Stepper("Identical strands: \(strands)", value: $strands, in: 1...12)
                if let grams, let meters, let length {
                    let path = reverse ? length / grams * meters / Double(strands) : length * (yards ? 0.9144 : 1)
                    if let result = try? StudioMath.yarn(skeinGrams: grams, skeinMeters: meters, pathMeters: path, strands: strands) {
                        Text("\(result.grams.formatted(.number.precision(.fractionLength(0...1)))) g · \((result.meters / (yards ? 0.9144 : 1)).formatted(.number.precision(.fractionLength(0...1)))) \(yards ? "yd" : "m") total")
                        Text("\(result.skeins) skeins")
                    } else { Text("Enter positive quantities within range.").foregroundStyle(StudioStyle.muted) }
                }
            }
        }.navigationTitle("Yarn calculator")
    }
}
struct ShapingTool: View {
    @State private var start: Int?
    @State private var end: Int?
    @State private var rows: Int?
    @State private var amount = 2
    @State private var side = RowSide.any
    @State private var symmetry = false
    @State private var result: [ShapingEvent] = []
    @State private var message = ""
    var body: some View {
        Form {
            TextField("Starting stitches", value: $start, format: .number).keyboardType(.numberPad)
            TextField("Target stitches", value: $end, format: .number).keyboardType(.numberPad)
            TextField("Available rows", value: $rows, format: .number).keyboardType(.numberPad)
            TextField("Stitches per event", value: $amount, format: .number).keyboardType(.numberPad)
            Picker("Allowed rows", selection: $side) { ForEach(RowSide.allCases) { Text($0.rawValue).tag($0) } }
            Toggle("Balanced changes on both sides", isOn: $symmetry)
            Button("Calculate shaping") {
                do {
                    result = try StudioMath.shape(start: start ?? 0, end: end ?? 0, rows: rows ?? 0,
                                                  change: amount, side: side, symmetric: symmetry)
                    message = "\(result.count) shaping events · \((rows ?? 0) - result.count) plain rows"
                } catch { message = error.localizedDescription; result = [] }
            }
            if !message.isEmpty { Text(message) }
            ForEach(result, id: \.row) { event in
                LabeledContent("Row \(event.row)", value: "\(event.change > 0 ? "+" : "")\(event.change) → \(event.total) sts")
            }
        }.navigationTitle("Increase & decrease")
    }
}
struct ScreenRuler: View {
    @AppStorage("rulerPointsPerCM") private var calibrated = 0.0
    @AppStorage("imperial") private var imperial = false
    @State private var reference = 180.0
    @State private var vertical = false
    private var step: Double { calibrated * (imperial ? 2.54 : 1) }
    var body: some View {
        StudioPage(title: "Screen ruler") {
            if calibrated == 0 { Text("Uncalibrated") }
            Text("Match the line to the long edge of an 85.60 mm standard card.")
            Capsule().fill(StudioStyle.accent).frame(width: reference, height: 4)
            Slider(value: $reference, in: 100...270).accessibilityLabel("Reference line length")
            Button("Save calibration") { calibrated = reference / 8.56 }.buttonStyle(.borderedProminent)
            if step > 0 {
                Toggle("Vertical ruler", isOn: $vertical)
                Canvas { context, size in
                    let span = vertical ? size.height : size.width
                    for tick in 0...Int(span / step * 10) {
                        let offset = Double(tick) * step / 10
                        let major = tick.isMultiple(of: 10)
                        var mark = Path()
                        mark.move(to: vertical ? CGPoint(x: 0, y: offset) : CGPoint(x: offset, y: 0))
                        mark.addLine(to: vertical ? CGPoint(x: major ? 24 : 9, y: offset) : CGPoint(x: offset, y: major ? 24 : 9))
                        context.stroke(mark, with: .color(StudioStyle.ink))
                        if major {
                            let point = vertical ? CGPoint(x: 32, y: offset) : CGPoint(x: offset, y: 31)
                            context.draw(Text("\(tick / 10)").font(.caption2), at: point, anchor: .topLeading)
                        }
                    }
                }.frame(height: vertical ? 300 : 52).accessibilityLabel(imperial ? "Ruler in inches" : "Ruler in centimeters")
                Text(imperial ? "Inches" : "Centimeters")
                Button("Clear calibration") { calibrated = 0 }
            }
        }
    }
}
