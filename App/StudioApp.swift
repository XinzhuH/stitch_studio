import SwiftUI
import SwiftData
import UniformTypeIdentifiers

@Model final class LibraryState {
    @Attribute(.unique) var key: String
    @Attribute(.externalStorage) var contents: Data
    init(contents: Data) {
        key = "studio"
        self.contents = contents
    }
}

@Model final class LibraryAsset {
    @Attribute(.unique) var key: String
    @Attribute(.externalStorage) var contents: Data
    init(key: String, contents: Data) {
        self.key = key
        self.contents = contents
    }
}

enum StudioSchemaV1: VersionedSchema {
    static let versionIdentifier = Schema.Version(1, 0, 0)
    static var models: [any PersistentModel.Type] { [LibraryState.self, LibraryAsset.self] }
}
enum StudioMigration: SchemaMigrationPlan {
    static var schemas: [any VersionedSchema.Type] { [StudioSchemaV1.self] }
    static var stages: [MigrationStage] { [] }
}

@MainActor @Observable final class StudioStore {
    private let context: ModelContext
    private let container: ModelContainer
    private let state: LibraryState
    @ObservationIgnored private var assets: [String: LibraryAsset] = [:]
    private(set) var library: Library
    var error: String?

    init(context: ModelContext) throws {
        self.context = context
        self.container = context.container
        let records = try context.fetch(FetchDescriptor<LibraryState>())
        if let record = records.first {
            state = record
            var manifest = try JSONDecoder().decode(Library.self, from: record.contents)
            let stored = try context.fetch(FetchDescriptor<LibraryAsset>())
            let lookup = Dictionary(uniqueKeysWithValues: stored.map { ($0.key, $0) })
            assets = lookup
            manifest.visitAssets { key, value in value = lookup[key]?.contents ?? value }
            guard manifest.patterns.allSatisfy({ $0.filename == nil || $0.pdf != nil }) else {
                throw StudioError.invalid("A saved pattern PDF is missing.")
            }
            try manifest.validate()
            library = manifest
        } else {
            let library = Library()
            self.library = library
            state = try LibraryState(contents: JSONEncoder().encode(library))
            context.insert(state)
            try context.save()
        }
    }

    @discardableResult func change(_ apply: (inout Library) throws -> Void) -> Bool {
        var proposed = library
        do {
            try apply(&proposed)
            var manifest = proposed
            var nextAssets = assets
            var kept = Set<String>()
            manifest.visitAssets { key, value in
                guard let data = value else { return }
                kept.insert(key)
                if let existing = assets[key] {
                    if existing.contents != data { existing.contents = data }
                } else {
                    let record = LibraryAsset(key: key, contents: data)
                    context.insert(record)
                    nextAssets[key] = record
                }
                value = nil
            }
            for key in Set(assets.keys).subtracting(kept) {
                if let record = nextAssets.removeValue(forKey: key) { context.delete(record) }
            }
            state.contents = try JSONEncoder().encode(manifest)
            try context.save()
            assets = nextAssets
            library = proposed
            return true
        } catch {
            context.rollback()
            self.error = error.localizedDescription
            return false
        }
    }

    func project(_ id: UUID, change: (inout Project) throws -> Void) {
        self.change { library in
            guard let index = library.projects.firstIndex(where: { $0.id == id }) else { return }
            try change(&library.projects[index])
            library.projects[index].modified = Date()
        }
    }
}

struct BackupDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data = Data()) { self.data = data }
    init(configuration: ReadConfiguration) throws {
        guard let data = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        self.data = data
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper {
        FileWrapper(regularFileWithContents: data)
    }
}

func readFile(_ url: URL, limit: Int = 150 * 1024 * 1024) throws -> Data {
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    if let size = try url.resourceValues(forKeys: [.fileSizeKey]).fileSize, size > limit {
        throw StudioError.invalid("This file exceeds the import size limit.")
    }
    return try Data(contentsOf: url)
}

@main @MainActor struct StitchStudioApp: App {
    @AppStorage("sampleMode") private var sampleMode = false
    @State private var sampleStore: StudioStore?
    private let result: Result<StudioStore, Error>

    init() {
        do {
            let database = try ModelContainer(for: Schema(versionedSchema: StudioSchemaV1.self),
                                              migrationPlan: StudioMigration.self)
            let store = try StudioStore(context: database.mainContext)
            result = .success(store)
        } catch {
            result = .failure(error)
        }
    }

    var body: some Scene {
        WindowGroup {
            switch result {
            case .success(let store):
                Group {
                    if sampleMode, let sampleStore {
                        StudioTabs().environment(sampleStore).id("sample")
                    } else {
                        StudioTabs().environment(store).id("personal")
                    }
                }
                .task(id: sampleMode) {
                    guard sampleMode else { sampleStore = nil; return }
                    do {
                        let schema = Schema(versionedSchema: StudioSchemaV1.self)
                        let configuration = ModelConfiguration(schema: schema, isStoredInMemoryOnly: true)
                        let container = try ModelContainer(for: schema, configurations: [configuration])
                        let demo = try StudioStore(context: container.mainContext)
                        let library = try Library.example()
                        guard demo.change({ $0 = library }) else {
                            throw StudioError.invalid(demo.error ?? "Could not load sample mode.")
                        }
                        sampleStore = demo
                    } catch {
                        store.error = error.localizedDescription
                        sampleMode = false
                    }
                }
            case .failure(let error):
                ContentUnavailableView("Studio could not open", systemImage: "externaldrive.badge.exclamationmark",
                                       description: Text(error.localizedDescription))
            }
        }
    }
}
