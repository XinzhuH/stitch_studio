import SwiftUI
import PDFKit

struct StudioTabs: View {
    @Environment(StudioStore.self) private var store
    @AppStorage("appearance") private var appearance = "System"
    var body: some View {
        @Bindable var store = store
        TabView {
            NavigationStack { Dashboard() }.tabItem { Label("Studio", systemImage: "house") }
            NavigationStack { StashView() }.tabItem { Label("Stash", systemImage: "shippingbox") }
            NavigationStack { PatternsView() }.tabItem { Label("Patterns", systemImage: "book.closed") }
            NavigationStack { ProjectsView() }.tabItem { Label("Projects", systemImage: "square.stack") }
            NavigationStack { ToolsView() }.tabItem { Label("Tools", systemImage: "ruler") }
        }
        .tint(StudioStyle.accent)
        .preferredColorScheme(appearance == "Light" ? .light : appearance == "Dark" ? .dark : nil)
        .alert("Stitch Studio", isPresented: Binding(get: { store.error != nil }, set: { if !$0 { store.error = nil } })) {
            Button("OK") { store.error = nil }
        } message: { Text(store.error ?? "") }
    }
}
struct Dashboard: View {
    @AppStorage("sampleMode") private var sampleMode = false
    @Environment(StudioStore.self) private var store
    @State private var addYarn = false
    @State private var addPattern = false
    @State private var addProject = false
    @State private var addSwatch = false
    var body: some View {
        let library = store.library
        let active = library.projects.filter { $0.status.editable && $0.status != .planned }.sorted { $0.modified > $1.modified }
        StudioPage(title: "Stitch Studio") {
            if sampleMode { Label("Sample workspace · changes are temporary", systemImage: "info.circle").font(.footnote) }
            VStack(alignment: .leading, spacing: 10) {
                Text("On the needles").font(.system(.title2, design: .serif))
                if active.isEmpty {
                    Button { addProject = true } label: {
                        StudioTile(title: "Start a project", detail: "Choose a pattern, yarn, and your first section.", symbol: "plus")
                    }.buttonStyle(.plain)
                }
                ForEach(active) { project in
                    NavigationLink {
                        ProjectView(id: project.id)
                    } label: {
                        let section = project.sections.first { $0.id == project.sectionID } ?? project.sections.first
                        VStack(alignment: .leading, spacing: 7) {
                            LocalPhoto(data: project.photo, symbol: "square.stack").frame(height: 140)
                            Text(project.name).font(.system(.title2, design: .serif))
                            if let section { Text("\(section.name) · \(section.counter.completed) rows completed") }
                            Text(project.modified.formatted(date: .abbreviated, time: .shortened)).font(.caption)
                            Text("Resume").font(.headline).foregroundStyle(StudioStyle.accent)
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(12).background(StudioStyle.surface, in: RoundedRectangle(cornerRadius: 16))
                    }.buttonStyle(.plain)
                }
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("Overview").font(.system(.title2, design: .serif))
                Text("\(library.lots.count) yarn lots · \(library.patterns.count) patterns · \(active.count) active · \(library.finished.count) finished")
                let grams = library.lots.reduce(0.0) { $0 + library.inventory.physical($1.id) }
                Text("\(grams.formatted(.number.precision(.fractionLength(0...1)))) g in stock").foregroundStyle(StudioStyle.muted)
            }
            VStack(alignment: .leading, spacing: 8) {
                Text("Quick tools").font(.system(.title2, design: .serif))
                NavigationLink { StandaloneCounter() } label: { StudioTile(title: "Row counter", detail: "", symbol: "number") }
                NavigationLink { SizingTool() } label: { StudioTile(title: "Gauge & sizing", detail: "", symbol: "ruler") }
                NavigationLink { YarnTool() } label: { StudioTile(title: "Yarn calculator", detail: "", symbol: "scalemass") }
            }.buttonStyle(.plain)
            VStack(alignment: .leading, spacing: 8) {
                Text("Libraries").font(.system(.title2, design: .serif))
                NavigationLink { SwatchLibraryView() } label: { StudioTile(title: "Swatches", detail: "\(library.swatches.count) saved", symbol: "square.grid.3x3") }
                NavigationLink { MeasurementsView() } label: { StudioTile(title: "Measurement profiles", detail: "", symbol: "person.crop.rectangle") }
                NavigationLink { FinishedView() } label: { StudioTile(title: "Finished objects", detail: "", symbol: "checkmark.seal") }
            }.buttonStyle(.plain)
            if let lot = library.lots.max(by: { $0.created < $1.created }) {
                VStack(alignment: .leading, spacing: 8) {
                    Text("Recent activity").font(.system(.title2, design: .serif))
                    NavigationLink { LotView(id: lot.id) } label: { StudioTile(title: library.label(lot.id), detail: "Latest yarn lot", symbol: "shippingbox") }
                }.buttonStyle(.plain)
            }
        }
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                NavigationLink { StudioSettings() } label: { Image(systemName: "gearshape").accessibilityLabel("Settings") }
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button("Add yarn") { addYarn = true }
                    Button("Import pattern") { addPattern = true }
                    Button("New project") { addProject = true }
                    Button("Add swatch") { addSwatch = true }
                } label: { Image(systemName: "plus").accessibilityLabel("Quick add") }
            }
        }
        .sheet(isPresented: $addYarn) { YarnEditor() }
        .sheet(isPresented: $addPattern) { PatternEditor() }
        .sheet(isPresented: $addProject) { ProjectEditor() }
        .sheet(isPresented: $addSwatch) { SwatchEditor() }
    }
}
struct StudioSettings: View {
    @AppStorage("sampleMode") private var sampleMode = false
    @Environment(StudioStore.self) private var store
    @AppStorage("appearance") private var appearance = "System"
    @AppStorage("imperial") private var imperial = false
    @AppStorage("haptics") private var haptics = true
    @AppStorage("yarnEndpoint") private var endpoint = ""
    @State private var export = false
    @State private var importing = false
    @State private var backup = BackupDocument()
    @State private var pending: Library?
    var body: some View {
        Form {
            Picker("Appearance", selection: $appearance) {
                ForEach(["System", "Light", "Dark"], id: \.self) { Text($0).tag($0) }
            }
            Toggle("Use inches in sizing and measurements", isOn: $imperial)
            Toggle("Counter haptics", isOn: $haptics)
            Toggle("Use sample workspace", isOn: $sampleMode)
            Section("Online yarn search") {
                TextField("Authorized HTTPS endpoint", text: $endpoint)
                    .textInputAutocapitalization(.never).keyboardType(.URL).autocorrectionDisabled()
                Text("Configure an authorized service. Searches send your query to this endpoint.").font(.footnote)
            }
            Section("Backup") {
                Button("Export full backup") {
                    do {
                        backup = try BackupDocument(data: JSONEncoder().encode(store.library))
                        export = true
                    } catch { store.error = error.localizedDescription }
                }
                Button("Restore from backup") { importing = true }
            }
        }
        .navigationTitle("Settings")
        .fileExporter(isPresented: $export, document: backup, contentType: .json, defaultFilename: "Stitch Studio Backup") {
            if case .failure(let error) = $0 { store.error = error.localizedDescription }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            do {
                let next = try JSONDecoder().decode(Library.self, from: readFile(result.get()))
                try next.validate()
                guard next.patterns.allSatisfy({ $0.pdf.map { (PDFDocument(data: $0)?.pageCount ?? 0) > 0 } ?? true }) else {
                    throw StudioError.invalid("The backup contains an unreadable PDF.")
                }
                pending = next
            } catch { store.error = error.localizedDescription }
        }
        .confirmationDialog("Replace this library with the selected backup?",
                            isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } }),
                            titleVisibility: .visible, presenting: pending) { library in
            Button("Replace library", role: .destructive) { store.change { $0 = library }; pending = nil }
        } message: { _ in Text("Export your current library first if you want to keep it.") }
    }
}
