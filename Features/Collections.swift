import SwiftUI

struct SwatchLibraryView: View {
    @Environment(StudioStore.self) private var store
    @State private var search = ""
    @State private var add = false
    var body: some View {
        StudioPage(title: "Swatches") {
            let samples = store.library.swatches.filter {
                search.isEmpty || ($0.name + " " + $0.stitchPattern + " " + ($0.lotID.map(store.library.label) ?? ""))
                    .localizedCaseInsensitiveContains(search)
            }
            if samples.isEmpty { ContentUnavailableView("No matching swatches", systemImage: "square.grid.3x3") }
            ForEach(samples) { sample in
                NavigationLink { SwatchDetail(id: sample.id) } label: {
                    StudioTile(title: sample.name, detail: sample.stitchPattern, symbol: "square.grid.3x3")
                }.buttonStyle(.plain)
            }
        }
        .searchable(text: $search)
        .toolbar { Button { add = true } label: { Image(systemName: "plus").accessibilityLabel("Add swatch") } }
        .sheet(isPresented: $add) { SwatchEditor() }
    }
}
struct SwatchDetail: View {
    @Environment(StudioStore.self) private var store
    @AppStorage("imperial") private var imperial = false
    let id: UUID
    @State private var edit = false
    var body: some View {
        if let sample = store.library.swatches.first(where: { $0.id == id }) {
            StudioPage(title: sample.name) {
                if let photo = sample.photo { LocalPhoto(data: photo, symbol: "square.grid.3x3").frame(height: 160) }
                if let lot = sample.lotID { Text(store.library.label(lot)) }
                Text("\(sample.stitchPattern) · \(sample.inRound ? "In the round" : "Flat") · \(sample.strands) strand(s)")
                if let needle = sample.needleMM { Text("\(needle.formatted()) mm needle or hook") }
                reading(sample.before, label: "Before blocking")
                if let after = sample.after {
                    reading(after, label: "After blocking")
                    Text("Width change \((after.widthCM / sample.before.widthCM - 1).formatted(.percent.precision(.fractionLength(1))))")
                    Text("Height change \((after.heightCM / sample.before.heightCM - 1).formatted(.percent.precision(.fractionLength(1))))")
                }
                if !sample.notes.isEmpty { Text(sample.notes) }
            }
            .toolbar { Button("Edit") { edit = true } }
            .sheet(isPresented: $edit) { SwatchEditor(existing: sample) }
        }
    }
    private func reading(_ reading: Reading, label: String) -> some View {
        let gauge = try? reading.gauge()
        let span = imperial ? 10.16 : 10
        let number = FloatingPointFormatStyle<Double>.number.precision(.fractionLength(0...2))
        return VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.system(.title2, design: .serif))
            if let gauge {
                Text("\((gauge.stitchesPerCM * span).formatted(number)) stitches · \((gauge.rowsPerCM * span).formatted(number)) rows per \(imperial ? "4 in" : "10 cm")")
            }
        }
    }
}
struct SwatchEditor: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @AppStorage("imperial") private var imperial = false
    var existing: Swatch?
    @State private var name = ""
    @State private var lot: UUID?
    @State private var needle: Double?
    @State private var stitchPattern = ""
    @State private var round = false
    @State private var strands = 1
    @State private var before = ReadingInput()
    @State private var after = ReadingInput()
    @State private var includesBlocked = false
    @State private var photo: Data?
    @State private var notes = ""
    private var factor: Double { imperial ? 2.54 : 1 }

    var body: some View {
        NavigationStack {
            Form {
                TextField("Swatch name", text: $name)
                Picker("Yarn lot", selection: $lot) {
                    Text("None").tag(nil as UUID?)
                    ForEach(store.library.lots) { Text(store.library.label($0.id)).tag(Optional($0.id)) }
                }
                NumberField(label: "Needle or hook size (mm)", value: $needle)
                TextField("Stitch pattern", text: $stitchPattern)
                Toggle("Worked in the round", isOn: $round)
                Stepper("Strands: \(strands)", value: $strands, in: 1...20)
                Section("Before blocking") { ReadingFields(reading: $before, imperial: imperial) }
                Section("After blocking") {
                    Toggle("Record blocked measurements", isOn: $includesBlocked)
                    if includesBlocked { ReadingFields(reading: $after, imperial: imperial) }
                }
                TextField("Notes", text: $notes, axis: .vertical)
                PhotoField(data: $photo)
            }
            .navigationTitle(existing == nil ? "Add swatch" : "Edit swatch")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).disabled(name.cleaned.isEmpty) }
            }
            .onAppear {
                guard let existing else { return }
                name = existing.name; lot = existing.lotID; needle = existing.needleMM
                stitchPattern = existing.stitchPattern; round = existing.inRound; strands = existing.strands
                before = ReadingInput(existing.before, factor: factor)
                if let blocked = existing.after { includesBlocked = true; after = ReadingInput(blocked, factor: factor) }
                photo = existing.photo; notes = existing.notes
            }
        }
    }
    private func save() {
        if store.change({ library in
            guard needle.map({ $0.isFinite && $0 > 0 }) ?? true else { throw StudioError.invalid("Enter a valid tool size.") }
            let measured = try before.value(factor: factor)
            let blocked = try includesBlocked ? after.value(factor: factor) : nil
            var swatch = existing ?? Swatch(name: name.cleaned, before: measured)
            swatch.name = name.cleaned; swatch.before = measured; swatch.after = blocked; swatch.lotID = lot
            swatch.needleMM = needle; swatch.stitchPattern = stitchPattern; swatch.inRound = round; swatch.strands = strands
            swatch.photo = photo; swatch.notes = notes
            if let index = library.swatches.firstIndex(where: { $0.id == swatch.id }) {
                library.swatches[index] = swatch
            } else { library.swatches.append(swatch) }
        }) { dismiss() }
    }
}
private struct ReadingInput {
    var width: Double?
    var height: Double?
    var stitches: Double?
    var rows: Double?
    init() {}
    init(_ record: Reading, factor: Double) {
        width = record.widthCM / factor; height = record.heightCM / factor
        stitches = record.stitches; rows = record.rows
    }
    func value(factor: Double) throws -> Reading {
        let record = Reading(stitches: stitches ?? 0, rows: rows ?? 0,
                             widthCM: (width ?? 0) * factor, heightCM: (height ?? 0) * factor)
        _ = try record.gauge()
        return record
    }
}
private struct ReadingFields: View {
    @Binding var reading: ReadingInput
    var imperial: Bool
    var body: some View {
        let unit = imperial ? "in" : "cm"
        NumberField(label: "Width (\(unit))", value: $reading.width)
        NumberField(label: "Height (\(unit))", value: $reading.height)
        NumberField(label: "Measured stitches", value: $reading.stitches)
        NumberField(label: "Measured rows", value: $reading.rows)
    }
}

struct MeasurementsView: View {
    @Environment(StudioStore.self) private var store
    @State private var adding = false
    @State private var name = ""
    var body: some View {
        StudioPage(title: "Measurements") {
            if store.library.people.isEmpty { ContentUnavailableView("No profiles yet", systemImage: "person.crop.rectangle") }
            ForEach(store.library.people) { profile in
                NavigationLink { MeasurementsDetail(id: profile.id) } label: {
                    StudioTile(title: profile.name, detail: "Body measurements", symbol: "person.crop.rectangle")
                }.buttonStyle(.plain)
            }
        }
        .toolbar { Button { name = ""; adding = true } label: { Image(systemName: "plus").accessibilityLabel("New profile") } }
        .alert("New measurement profile", isPresented: $adding) {
            TextField("Name", text: $name)
            Button("Cancel", role: .cancel) {}
            Button("Create") {
                if !name.cleaned.isEmpty { store.change { $0.people.append(MeasurementProfile(name: name.cleaned)) } }
            }
        }
    }
}
struct MeasurementsDetail: View {
    @Environment(StudioStore.self) private var store
    @AppStorage("imperial") private var imperial = false
    let id: UUID
    @State private var key = "Bust / Chest"
    @State private var amount: Double?
    @State private var notes = ""
    @State private var date = Date()
    private let keys = ["Height", "Bust / Chest", "Waist", "Hip", "Shoulder width", "Neck circumference", "Back length",
                        "Arm length", "Upper arm circumference", "Wrist circumference", "Armhole depth",
                        "Head circumference", "Head height", "Face opening", "Palm circumference", "Palm length",
                        "Thumb circumference", "Thumb length", "Foot length", "Foot circumference", "Ankle circumference",
                        "Calf circumference", "Heel diagonal"]
    var body: some View {
        if let profile = store.library.people.first(where: { $0.id == id }) {
            Form {
                Section("Record a body measurement") {
                    Picker("Measurement", selection: $key) { ForEach(keys, id: \.self) { Text($0) } }
                    NumberField(label: imperial ? "Inches" : "Centimeters", value: $amount)
                    DatePicker("Measured on", selection: $date, displayedComponents: .date)
                    TextField("Notes", text: $notes)
                    Button("Save measurement") {
                        guard let amount, amount.isFinite, amount > 0 else { return }
                        let cm = amount * (imperial ? 2.54 : 1)
                        if store.change({ library in
                            if let i = library.people.firstIndex(where: { $0.id == id }) {
                                library.people[i].history.append(.init(key: key, cm: cm, notes: notes, date: date))
                            }
                        }) { self.amount = nil; notes = "" }
                    }.disabled(amount.map { !$0.isFinite || $0 <= 0 } ?? true)
                }
                Section("History") {
                    ForEach(profile.history.sorted(by: { $0.date > $1.date })) { entry in
                        VStack(alignment: .leading) {
                            let displayed = entry.cm / (imperial ? 2.54 : 1)
                            LabeledContent(entry.key, value: "\(displayed.formatted(.number.precision(.fractionLength(0...2)))) \(imperial ? "in" : "cm")")
                            Text(entry.date.formatted(date: .abbreviated, time: .omitted)).font(.caption)
                            if !entry.notes.isEmpty { Text(entry.notes).font(.subheadline) }
                        }
                    }
                }
            }.navigationTitle(profile.name)
        }
    }
}
struct FinishedView: View {
    @Environment(StudioStore.self) private var store
    var body: some View {
        StudioPage(title: "Finished objects") {
            if store.library.finished.isEmpty { ContentUnavailableView("No finished objects", systemImage: "checkmark.seal") }
            ForEach(store.library.finished.sorted(by: { $0.date > $1.date })) { item in
                NavigationLink { FinishedDetail(item: item) } label: {
                    StudioTile(title: item.name, detail: item.date.formatted(date: .abbreviated, time: .omitted), symbol: "checkmark.seal")
                }.buttonStyle(.plain)
            }
        }
    }
}
struct FinishedDetail: View {
    let item: FinishedObject
    var body: some View {
        StudioPage(title: item.name) {
            if let photo = item.photo { LocalPhoto(data: photo, symbol: "checkmark.seal").frame(height: 200) }
            Text(item.date.formatted(date: .long, time: .omitted))
            if let pattern = item.patternTitle { Text(pattern) }
            if let sizing = item.sizing { SizingSummary(result: sizing) }
            VStack(alignment: .leading, spacing: 10) {
                Text("Yarn used").font(.system(.title2, design: .serif))
                if item.materials.isEmpty { Text("No yarn consumption was recorded.") }
                ForEach(item.materials) { material in
                    LabeledContent(material.name, value: "\(material.grams.formatted()) g")
                    ForEach(material.fibers) { fiber in
                        Text([fiber.name, fiber.percentage.map { "\($0.formatted())%" }].compactMap { $0 }.joined(separator: " "))
                            .font(.caption)
                    }
                }
            }
            VStack(alignment: .leading, spacing: 10) {
                Text("Care instructions").font(.system(.title2, design: .serif))
                let profile = item.care.profile
                if let wash = profile.washMethods, !wash.isEmpty {
                    Text(wash.map(\.rawValue).sorted().joined(separator: " or "))
                }
                if let max = profile.maxWashC { Text("Lowest known wash limit: \(max.formatted()) °C") }
                if let drying = profile.drying, !drying.isEmpty {
                    Text(drying.map(\.rawValue).sorted().joined(separator: " or "))
                }
                if profile.tumble == false { Text("Do not tumble dry") }
                if profile.bleach == false { Text("Do not bleach") }
                if profile.iron == false { Text("Do not iron") }
                if profile.dryClean == false { Text("Do not dry clean") }
                ForEach(item.care.warnings, id: \.self) { Label($0, systemImage: "exclamationmark.triangle") }
                ForEach(item.materials) { material in
                    if !material.care.notes.isEmpty { Text("\(material.name): \(material.care.notes)").font(.footnote) }
                }
                ForEach(item.care.sources, id: \.self) { source in
                    if let url = URL(string: source), url.scheme == "https", url.host != nil {
                        Link(source, destination: url)
                    } else { Text(source).font(.footnote) }
                }
            }
        }
    }
}
