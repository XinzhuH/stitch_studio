import SwiftUI

struct StashView: View {
    @Environment(StudioStore.self) private var store
    @State private var query = ""
    @State private var grid = true
    @State private var filter = "All"
    @State private var group = "None"
    @State private var adding = false
    var body: some View {
        let library = store.library
        let lots = library.lots.filter { lot in
            let inStock = library.inventory.physical(lot.id) > 0.000_001
            return (query.isEmpty || library.label(lot.id).localizedCaseInsensitiveContains(query)
                    || lot.location.localizedCaseInsensitiveContains(query)) &&
                (filter == "All" || (filter == "In stock" && inStock) || (filter == "Used up" && !inStock) ||
                 (filter == "Reserved" && library.inventory.reserved(lot.id) > 0) ||
                 (filter == "Unreserved" && library.inventory.reserved(lot.id) == 0))
        }
        let grouped = Dictionary(grouping: lots) { lot -> String in
            let product = library.products.first { $0.id == lot.productID }
            let value: String?
            switch group {
            case "Brand": value = library.brands.first { $0.id == product?.brandID }?.name
            case "Color": value = library.colors.first { $0.id == lot.colorID }?.name
            case "Fiber": value = product?.fibers.first?.name
            case "Yarn weight": value = product?.weight
            case "Location": value = lot.location
            default: return ""
            }
            return value.flatMap { $0.isEmpty ? nil : $0 } ?? "Unspecified"
        }
        StudioPage(title: String(localized: "Yarn stash")) {
            Picker("Stock", selection: $filter) {
                ForEach(["All", "In stock", "Used up", "Reserved", "Unreserved"], id: \.self) { Text($0) }
            }
            .pickerStyle(.menu)
            Picker("Group by", selection: $group) {
                ForEach(["None", "Brand", "Color", "Fiber", "Yarn weight", "Location"], id: \.self) { Text($0) }
            }
            if lots.isEmpty {
                ContentUnavailableView("No matching yarn", systemImage: "shippingbox",
                                       description: Text("Add yarn or change your search."))
            }
            ForEach(grouped.keys.sorted(), id: \.self) { key in
                if !key.isEmpty { Text(key).font(.system(.title2, design: .serif)) }
                LazyVGrid(columns: grid ? [GridItem(.adaptive(minimum: 155), spacing: 12)] : [GridItem(.flexible())], spacing: 12) {
                    ForEach(grouped[key] ?? []) { lot in
                        lotTile(lot, library: library)
                    }
                }
            }
        }
        .searchable(text: $query, prompt: "Brand, yarn, color or location")
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Button { grid.toggle() } label: { Image(systemName: grid ? "list.bullet" : "square.grid.2x2").accessibilityLabel("Change layout") }
                Button { adding = true } label: { Image(systemName: "plus").accessibilityLabel("Add yarn") }
            }
        }
        .sheet(isPresented: $adding) { YarnEditor() }
    }
    private func lotTile(_ lot: YarnLot, library: Library) -> some View {
        NavigationLink { LotView(id: lot.id) } label: {
            VStack(alignment: .leading, spacing: 7) {
                if grid { LocalPhoto(data: lot.photo, symbol: "shippingbox").frame(height: 110) }
                Text(library.label(lot.id)).font(.headline)
                Text("\(library.inventory.available(lot.id).formatted()) g available").font(.subheadline)
                if let meters = library.inventory.physicalMeters(lot.id) { Text("\(meters.formatted()) m in stock").font(.caption) }
                if library.inventory.reserved(lot.id) > 0 {
                    Text("\(library.inventory.reserved(lot.id).formatted()) g reserved").font(.caption)
                }
            }.frame(maxWidth: .infinity, alignment: .leading)
            .padding(12).background(StudioStyle.surface, in: RoundedRectangle(cornerRadius: 16))
        }.buttonStyle(.plain)
    }
}

struct YarnEditor: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    @AppStorage("yarnEndpoint") private var endpoint = ""
    var lot: YarnLot?
    @State private var search = ""
    @State private var searchTrigger = UUID()
    @State private var submitted = ""
    @State private var results: [YarnSearchResult] = []
    @State private var status = ""
    @State private var original = ""
    @State private var brand = ""
    @State private var name = ""
    @State private var color = ""
    @State private var code = ""
    @State private var batch = ""
    @State private var location = ""
    @State private var weight = ""
    @State private var fibers: [Fiber] = []
    @State private var grams: Double?
    @State private var skeinGrams: Double?
    @State private var skeinMeters: Double?
    @State private var photo: Data?
    @State private var notes = ""
    @State private var care = CareProfile()

    var body: some View {
        NavigationStack {
            Form {
                if lot == nil {
                    Section("Find a yarn") {
                        TextField("Brand or product name", text: $search)
                        if !search.cleaned.isEmpty {
                            ForEach(store.library.products.filter { product in
                                let brand = store.library.brands.first { $0.id == product.brandID }?.name ?? ""
                                return (brand + " " + product.name).localizedCaseInsensitiveContains(search.cleaned)
                            }) { product in
                                Button("Use \(product.name) from your library") {
                                    apply(product, brandName: store.library.brands.first { $0.id == product.brandID }?.name ?? "")
                                }
                            }
                        }
                        if let url = URL(string: endpoint.cleaned), url.scheme == "https", url.host != nil {
                            Button("Search authorized provider") { submitted = search.cleaned; searchTrigger = UUID() }
                                .disabled(search.cleaned.isEmpty)
                            if !status.isEmpty { Text(status).font(.footnote) }
                            ForEach(results) { result in
                                VStack(alignment: .leading) {
                                    Button([result.brand, result.name].compactMap { $0 }.joined(separator: " · ")) {
                                        let product = YarnProduct(name: result.name, skeinGrams: result.grams,
                                                                  skeinMeters: result.meters, source: result.source, retrievedAt: Date())
                                        apply(product, brandName: result.brand ?? "")
                                    }
                                    Link(result.source.host() ?? result.source.absoluteString, destination: result.source).font(.caption)
                                    if let grams = result.grams { Text("\(grams.formatted()) g per skein").font(.caption) }
                                    if let meters = result.meters { Text("\(meters.formatted()) m per skein").font(.caption) }
                                }
                            }
                        } else {
                            Text("Online search is unconfigured. Add an authorized provider in Settings or enter the label information below.").font(.footnote)
                        }
                    }
                }
                Section("Product") {
                    TextField("Brand", text: $brand)
                    TextField("Product name", text: $name)
                    TextField("Yarn weight category", text: $weight)
                    NumberField(label: "Grams per skein", value: $skeinGrams)
                    NumberField(label: "Meters per skein", value: $skeinMeters)
                    TextField("Product source URL", text: $original).keyboardType(.URL).textInputAutocapitalization(.never)
                }
                Section("Fiber composition") {
                    ForEach($fibers) { $fiber in
                        TextField("Fiber name", text: $fiber.name)
                        NumberField(label: "Percentage (optional)", value: $fiber.percentage)
                    }.onDelete { offsets in fibers.remove(atOffsets: offsets) }
                    Button("Add fiber", systemImage: "plus") {
                        fibers.append(Fiber(name: "", percentage: nil))
                    }
                }
                Section("Your lot") {
                    TextField("Color", text: $color)
                    TextField("Color code", text: $code)
                    TextField("Dye lot", text: $batch)
                    TextField("Storage location", text: $location)
                    if lot == nil { NumberField(label: "Purchased grams", value: $grams) }
                    TextField("Notes", text: $notes, axis: .vertical)
                    PhotoField(data: $photo)
                }
                CareFields(care: $care)
            }
            .navigationTitle(lot == nil ? "Add yarn" : "Edit yarn")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) { Button("Save", action: save).disabled(name.cleaned.isEmpty || color.cleaned.isEmpty) }
            }
            .task(id: searchTrigger) {
                guard !submitted.isEmpty, let url = URL(string: endpoint.cleaned) else { return }
                status = "Searching…"; results = []
                do {
                    let found = try await AuthorizedYarnProvider(endpoint: url).search(query: submitted)
                    try Task.checkCancellation()
                    results = found
                    status = found.isEmpty ? "No verified-source candidates returned." : ""
                } catch {
                    if !Task.isCancelled { status = error.localizedDescription }
                }
            }
            .onAppear {
                guard let lot, let product = store.library.products.first(where: { $0.id == lot.productID }) else { return }
                apply(product, brandName: store.library.brands.first { $0.id == product.brandID }?.name ?? "")
                let shade = store.library.colors.first { $0.id == lot.colorID }
                color = shade?.name ?? ""; code = shade?.code ?? ""
                batch = lot.batch; location = lot.location; photo = lot.photo; notes = lot.notes
            }
        }
    }
    private func apply(_ product: YarnProduct, brandName: String) {
        brand = brandName; name = product.name; original = product.source?.absoluteString ?? ""
        weight = product.weight; skeinGrams = product.skeinGrams; skeinMeters = product.skeinMeters
        fibers = product.fibers; care = product.care
    }
    private func save() {
        let success = store.change { library in
            guard [skeinGrams, skeinMeters].allSatisfy({ $0.map { $0.isFinite && $0 > 0 } ?? true }),
                  fibers.allSatisfy({ !$0.name.cleaned.isEmpty && ($0.percentage.map { $0 > 0 && $0 <= 100 } ?? true) }),
                  fibers.compactMap(\.percentage).reduce(0, +) <= 100.000_001,
                  care.maxWashC.map({ $0.isFinite && $0 >= 0 && $0 <= 100 }) ?? true else {
                throw StudioError.invalid("Check the yarn specifications and washing temperature.")
            }
            guard ![Verification.label, .manufacturer, .confirmed].contains(care.verification) || !care.source.cleaned.isEmpty else {
                throw StudioError.invalid("Record the source for verified care instructions.")
            }
            let source = original.cleaned.isEmpty ? nil : URL(string: original.cleaned)
            guard original.cleaned.isEmpty || (source?.scheme == "https" && source?.host != nil) else {
                throw StudioError.invalid("Enter a valid HTTPS product URL.")
            }
            let draft = YarnProduct(name: name.cleaned, weight: weight.cleaned,
                                    fibers: fibers.map { fiber in
                                        var cleaned = fiber
                                        cleaned.name = fiber.name.cleaned
                                        return cleaned
                                    },
                                    skeinGrams: skeinGrams, skeinMeters: skeinMeters, source: source,
                                    retrievedAt: source == nil ? nil : Date(), care: care)
            if let lot, let index = library.lots.firstIndex(where: { $0.id == lot.id }),
               let productIndex = library.products.firstIndex(where: { $0.id == lot.productID }) {
                let old = library.products[productIndex]
                if (old.skeinGrams != skeinGrams || old.skeinMeters != skeinMeters),
                   library.inventory.entries.contains(where: { entry in library.lots.contains { $0.productID == old.id && $0.id == entry.lotID } }) {
                    throw StudioError.invalid("Skein specifications are locked after inventory has been recorded.")
                }
                var updated = draft
                updated.id = old.id
                if let existing = library.brands.first(where: { $0.name.caseInsensitiveCompare(brand.cleaned) == .orderedSame }) {
                    updated.brandID = existing.id
                } else if !brand.cleaned.isEmpty {
                    let added = Brand(name: brand.cleaned); library.brands.append(added); updated.brandID = added.id
                }
                guard !library.products.contains(where: {
                    $0.id != updated.id && $0.brandID == updated.brandID && $0.name.caseInsensitiveCompare(updated.name) == .orderedSame
                }) else {
                    throw StudioError.invalid("A product with this brand and name already exists.")
                }
                library.products[productIndex] = updated
                if let shade = library.colors.firstIndex(where: { $0.id == lot.colorID }) {
                    library.colors[shade].name = color.cleaned; library.colors[shade].code = code.cleaned
                }
                library.lots[index].batch = batch; library.lots[index].location = location
                library.lots[index].photo = photo; library.lots[index].notes = notes
            } else {
                guard let grams, grams > 0 else { throw StudioError.invalid("Enter the purchased yarn weight.") }
                try library.addLot(brand: brand.cleaned, product: draft, color: color.cleaned, code: code.cleaned,
                                   batch: batch, location: location, grams: grams, photo: photo, notes: notes)
            }
        }
        if success { dismiss() }
    }
}

struct CareFields: View {
    @Binding var care: CareProfile
    var body: some View {
        Section("Care instructions") {
            Picker("Verification", selection: $care.verification) {
                ForEach(Verification.allCases) { Text($0.rawValue).tag($0) }
            }
            Picker("Washing", selection: $care.washMethods) {
                Text("Unknown").tag(nil as Set<WashMethod>?)
                Text("Hand wash only").tag(Optional(Set([WashMethod.hand])))
                Text("Machine wash only").tag(Optional(Set([WashMethod.machine])))
                Text("Hand or machine wash").tag(Optional(Set(WashMethod.allCases)))
                Text("Do not wash").tag(Optional(Set<WashMethod>()))
            }
            NumberField(label: "Maximum wash temperature (°C)", value: $care.maxWashC)
            Picker("Drying", selection: $care.drying) {
                Text("Unknown").tag(nil as Set<DryMethod>?)
                ForEach(DryMethod.allCases) { Text($0.rawValue).tag(Optional(Set([$0]))) }
            }
            permission("Tumble dry", $care.tumble)
            permission("Bleach", $care.bleach)
            permission("Iron", $care.iron)
            permission("Professional cleaning", $care.dryClean)
            TextField("Source (label or official URL)", text: $care.source)
            TextField("Care notes", text: $care.notes, axis: .vertical)
        }
    }
    private func permission(_ title: String, _ binding: Binding<Bool?>) -> some View {
        Picker(title, selection: binding) {
            Text("Unknown").tag(nil as Bool?)
            Text("Allowed").tag(Optional(true))
            Text("Prohibited").tag(Optional(false))
        }
    }
}

struct LotView: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let id: UUID
    @State private var edit = false
    @State private var confirm = false
    @State private var action = StockAction.purchase
    @State private var grams: Double?
    var body: some View {
        if let lot = store.library.lots.first(where: { $0.id == id }) {
            let inventory = store.library.inventory
            StudioPage(title: store.library.label(id)) {
                LocalPhoto(data: lot.photo, symbol: "shippingbox").frame(height: 180)
                VStack(alignment: .leading, spacing: 8) {
                    Text("\(inventory.physical(id).formatted()) g physical stock").font(.headline)
                    Text("\(inventory.available(id).formatted()) g available · \(inventory.reserved(id).formatted()) g reserved")
                    if let meters = inventory.physicalMeters(id) { Text("\(meters.formatted()) m in stock") }
                    if !lot.batch.isEmpty { Text("Dye lot \(lot.batch)") }
                    if !lot.location.isEmpty { Text(lot.location) }
                    if !lot.notes.isEmpty { Text(lot.notes) }
                    if let source = store.library.products.first(where: { $0.id == lot.productID })?.source {
                        Link("Product source", destination: source)
                    }
                }
                VStack(alignment: .leading, spacing: 10) {
                    Text("Inventory ledger").font(.system(.title2, design: .serif))
                    ForEach(inventory.entries.filter { $0.lotID == id }.reversed()) { entry in
                        LabeledContent(entry.action.rawValue.capitalized,
                                       value: "\(entry.grams.formatted()) g · \(entry.date.formatted(date: .abbreviated, time: .omitted))")
                    }
                    Picker("Transaction", selection: $action) {
                        ForEach([StockAction.purchase, .gift, .discard, .adjustment]) { Text($0.rawValue.capitalized).tag($0) }
                    }
                    NumberField(label: action == .adjustment ? "Signed adjustment (g)" : "Weight (g)", value: $grams)
                        .textFieldStyle(.roundedBorder)
                    Button("Record transaction") {
                        guard let grams, action == .adjustment || grams > 0 else { return }
                        let signed = action == .gift || action == .discard ? -grams : grams
                        if store.change({ try $0.record(lotID: id, projectID: nil, action: action, grams: signed) }) { self.grams = nil }
                    }.buttonStyle(.borderedProminent).disabled(grams == nil)
                }
            }
            .toolbar { Button("Edit") { edit = true }; Button(role: .destructive) { confirm = true } label: { Image(systemName: "trash").accessibilityLabel("Delete lot") } }
            .sheet(isPresented: $edit) { YarnEditor(lot: lot) }
            .confirmationDialog("Delete this lot and its standalone transactions?", isPresented: $confirm, titleVisibility: .visible) {
                Button("Delete lot", role: .destructive) {
                    if store.change({ try $0.removeLot(id) }) { dismiss() }
                }
            }
        }
    }
}
