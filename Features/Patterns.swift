import SwiftUI
import PDFKit
import UniformTypeIdentifiers

struct PatternsView: View {
    @Environment(StudioStore.self) private var store
    @State private var query = ""
    @State private var add = false
    var body: some View {
        StudioPage(title: String(localized: "Pattern library")) {
            let patterns = store.library.patterns.filter {
                query.isEmpty || ($0.title + " " + $0.designer).localizedCaseInsensitiveContains(query)
            }
            if patterns.isEmpty {
                ContentUnavailableView("No matching patterns", systemImage: "book.closed",
                                       description: Text("Import a PDF from Files or save a pattern reference."))
            }
            ForEach(patterns) { pattern in
                NavigationLink { PatternView(id: pattern.id) } label: {
                    StudioTile(title: pattern.title, detail: pattern.designer.isEmpty ? pattern.craft.rawValue : pattern.designer,
                               symbol: pattern.pdf == nil ? "book.closed" : "doc.richtext")
                }.buttonStyle(.plain)
            }
        }
        .searchable(text: $query)
        .toolbar { Button { add = true } label: { Image(systemName: "plus").accessibilityLabel("Import pattern") } }
        .sheet(isPresented: $add) { PatternEditor() }
    }
}
struct PatternEditor: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    var pattern: PatternRecord?
    @State private var title = ""
    @State private var designer = ""
    @State private var source = ""
    @State private var notes = ""
    @State private var craft = Craft.knitting
    @State private var data: Data?
    @State private var filename: String?
    @State private var importing = false
    var body: some View {
        NavigationStack {
            Form {
                TextField("Title", text: $title)
                TextField("Designer", text: $designer)
                Picker("Craft", selection: $craft) { ForEach(Craft.allCases) { Text($0.rawValue).tag($0) } }
                TextField("Source URL", text: $source).keyboardType(.URL).textInputAutocapitalization(.never)
                TextField("Notes", text: $notes, axis: .vertical)
                Section("Local PDF") {
                    if let filename { Text(filename) }
                    if pattern?.pdf == nil {
                        Button("Import PDF from Files", systemImage: "doc.badge.plus") { importing = true }
                    }
                }
            }
            .navigationTitle(pattern == nil ? "Import pattern" : "Edit pattern")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        let url = URL(string: source.cleaned)
                        guard source.cleaned.isEmpty || ((url?.scheme == "https" || url?.scheme == "http") && url?.host != nil) else {
                            store.error = "Enter a valid web URL."; return
                        }
                        if store.change({ library in
                            var value = pattern ?? PatternRecord(title: title.cleaned)
                            value.title = title.cleaned; value.designer = designer.cleaned; value.source = url
                            value.craft = craft; value.notes = notes; value.pdf = data; value.filename = filename
                            if let index = library.patterns.firstIndex(where: { $0.id == value.id }) {
                                value.page = library.patterns[index].page
                                library.patterns[index] = value
                            } else { library.patterns.append(value) }
                        }) { dismiss() }
                    }.disabled(title.cleaned.isEmpty)
                }
            }
            .onAppear {
                guard let pattern else { return }
                title = pattern.title; designer = pattern.designer; source = pattern.source?.absoluteString ?? ""
                notes = pattern.notes; craft = pattern.craft; data = pattern.pdf; filename = pattern.filename
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.pdf]) { result in
                do {
                    let url = try result.get()
                    let bytes = try readFile(url, limit: 50 * 1024 * 1024)
                    guard let document = PDFDocument(data: bytes), !document.isLocked, document.pageCount > 0 else {
                        throw StudioError.invalid("Choose a readable, unlocked PDF.")
                    }
                    data = bytes; filename = url.lastPathComponent
                    if title.cleaned.isEmpty { title = url.deletingPathExtension().lastPathComponent }
                } catch { store.error = error.localizedDescription }
            }
        }
    }
}
struct PatternView: View {
    @Environment(StudioStore.self) private var store
    let id: UUID
    @State private var edit = false
    var body: some View {
        if let pattern = store.library.patterns.first(where: { $0.id == id }) {
            Group {
                if let data = pattern.pdf {
                    PDFReader(data: data, initialPage: pattern.page) { page in
                        store.change { library in
                            if let i = library.patterns.firstIndex(where: { $0.id == id }) { library.patterns[i].page = page }
                        }
                    }
                } else {
                    StudioPage(title: pattern.title) {
                        if !pattern.designer.isEmpty { Text(pattern.designer) }
                        Text(pattern.notes)
                        if let source = pattern.source { Link("Open pattern website", destination: source) }
                    }
                }
            }
            .navigationTitle(pattern.title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { Button("Edit") { edit = true } }
            .sheet(isPresented: $edit) { PatternEditor(pattern: pattern) }
        }
    }
}
struct PDFReader: UIViewRepresentable {
    let data: Data
    let initialPage: Int
    var pageChanged: (Int) -> Void

    @MainActor final class Coordinator: NSObject {
        var notify: (Int) -> Void
        init(notify: @escaping (Int) -> Void) { self.notify = notify }
        @objc func pageChanged(_ note: Notification) {
            guard let view = note.object as? PDFView, let page = view.currentPage,
                  let document = view.document else { return }
            let index = document.index(for: page)
            guard index >= 0 && index < document.pageCount else { return }
            Task { @MainActor [weak self] in self?.notify(index) }
        }
    }

    func makeCoordinator() -> Coordinator { Coordinator(notify: pageChanged) }
    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePageContinuous
        view.document = PDFDocument(data: data)
        if let doc = view.document, let page = doc.page(at: min(max(0, initialPage), doc.pageCount - 1)), doc.pageCount > 0 {
            view.go(to: page)
        }
        NotificationCenter.default.addObserver(context.coordinator, selector: #selector(Coordinator.pageChanged(_:)),
                                               name: .PDFViewPageChanged, object: view)
        return view
    }
    func updateUIView(_ uiView: PDFView, context: Context) {
        context.coordinator.notify = pageChanged
    }
    static func dismantleUIView(_ uiView: PDFView, coordinator: Coordinator) {
        NotificationCenter.default.removeObserver(coordinator)
    }
}
