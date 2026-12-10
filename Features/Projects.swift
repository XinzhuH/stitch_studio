import SwiftUI

struct ProjectsView: View {
    @Environment(StudioStore.self) private var store
    @State private var add = false
    var body: some View {
        StudioPage(title: String(localized: "Projects")) {
            if store.library.projects.isEmpty {
                ContentUnavailableView("No projects yet", systemImage: "square.stack",
                                       description: Text("Start a project to connect your yarn, pattern, and rows."))
            }
            ForEach(store.library.projects.sorted(by: { $0.modified > $1.modified })) { project in
                NavigationLink { ProjectView(id: project.id) } label: {
                    StudioTile(title: project.name, detail: project.status.rawValue, symbol: "square.stack")
                }.buttonStyle(.plain)
            }
        }
        .toolbar { Button { add = true } label: { Image(systemName: "plus").accessibilityLabel("New project") } }
        .sheet(isPresented: $add) { ProjectEditor() }
    }
}
struct ProjectEditor: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    var project: Project?
    @State private var name = ""
    @State private var pattern: UUID?
    @State private var swatch: UUID?
    @State private var person: UUID?
    @State private var notes = ""
    @State private var status = ProjectStatus.planned
    @State private var craft = Craft.knitting
    @State private var photo: Data?
    var body: some View {
        NavigationStack {
            Form {
                TextField("Project name", text: $name)
                Picker("Craft", selection: $craft) { ForEach(Craft.allCases) { Text($0.rawValue).tag($0) } }
                Picker("Status", selection: $status) {
                    ForEach(ProjectStatus.allCases.filter(\.editable)) { Text($0.rawValue).tag($0) }
                }
                Picker("Pattern", selection: $pattern) {
                    Text("None").tag(nil as UUID?)
                    ForEach(store.library.patterns) { Text($0.title).tag(Optional($0.id)) }
                }
                Picker("Swatch", selection: $swatch) {
                    Text("None").tag(nil as UUID?)
                    ForEach(store.library.swatches) { Text($0.name).tag(Optional($0.id)) }
                }
                Picker("Measurements", selection: $person) {
                    Text("None").tag(nil as UUID?)
                    ForEach(store.library.people) { Text($0.name).tag(Optional($0.id)) }
                }
                TextField("Notes", text: $notes, axis: .vertical)
                PhotoField(data: $photo)
            }
            .navigationTitle(project == nil ? "New project" : "Edit project")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        if store.change({ library in
                            var value = Project(name: name.cleaned)
                            if let i = library.projects.firstIndex(where: { $0.id == project?.id }) { value = library.projects[i] }
                            value.name = name.cleaned; value.status = status; value.craft = craft
                            if value.patternID != pattern { value.readerPage = 0 }
                            value.patternID = pattern; value.swatchID = swatch; value.measurementID = person
                            value.notes = notes; value.photo = photo; value.modified = Date()
                            if let i = library.projects.firstIndex(where: { $0.id == value.id }) {
                                library.projects[i] = value
                            } else { library.projects.append(value) }
                        }) { dismiss() }
                    }.disabled(name.cleaned.isEmpty)
                }
            }
            .onAppear {
                guard let project else { return }
                name = project.name; pattern = project.patternID; swatch = project.swatchID
                person = project.measurementID; notes = project.notes; craft = project.craft
                status = project.status; photo = project.photo
            }
        }
    }
}
struct ProjectView: View {
    @Environment(StudioStore.self) private var store
    let id: UUID
    @State private var edit = false
    @State private var addingSection = false
    @State private var editingSection: ProjectSection?
    @State private var assign = false
    @State private var finish = false
    var body: some View {
        if let project = store.library.projects.first(where: { $0.id == id }) {
            StudioPage(title: project.name) {
                if let photo = project.photo { LocalPhoto(data: photo, symbol: "square.stack").frame(height: 155) }
                Text(project.status.rawValue).foregroundStyle(StudioStyle.muted)
                if !project.notes.isEmpty { Text(project.notes) }
                if let pattern = store.library.patterns.first(where: { $0.id == project.patternID }) {
                    if let data = pattern.pdf {
                        PDFReader(data: data, initialPage: project.readerPage) { page in
                            if page != store.library.projects.first(where: { $0.id == id })?.readerPage {
                                store.project(id) { $0.readerPage = page }
                            }
                        }.id(pattern.id).frame(height: 340).clipShape(RoundedRectangle(cornerRadius: 14))
                    } else {
                        NavigationLink { PatternView(id: pattern.id) } label: {
                            StudioTile(title: pattern.title, detail: "Pattern", symbol: "book.closed")
                        }.buttonStyle(.plain)
                    }
                }
                if let current = project.sections.first(where: { $0.id == project.sectionID }) ?? project.sections.first {
                    VStack(alignment: .leading, spacing: 10) {
                        Text(current.name).font(.system(.title2, design: .serif))
                        if let target = current.expectedRows { Text("\(target) planned rows") }
                        if !current.notes.isEmpty { Text(current.notes) }
                        if project.status.editable {
                            CounterPanel(counter: current.counter) { change in
                                store.project(id) { updated in
                                    if let i = updated.sections.firstIndex(where: { $0.id == current.id }) {
                                        change(&updated.sections[i].counter)
                                        if updated.status == .planned { updated.status = .active }
                                    }
                                }
                            }
                        } else { Text("\(current.counter.completed) rows completed") }
                    }.id(current.id)
                }
                sectionList(project)
                yarnList(project)
                if let saved = project.sizing { SizingSummary(result: saved) }
                if project.status.editable {
                    NavigationLink { SizingTool(projectID: id) } label: {
                        StudioTile(title: "Adapt sizing", detail: "Use your gauge and repeat constraints", symbol: "ruler")
                    }.buttonStyle(.plain)
                    Button("Complete project") { finish = true }.buttonStyle(.borderedProminent)
                } else if let item = store.library.finished.first(where: { $0.projectID == id }) {
                    NavigationLink("Open finished object") { FinishedDetail(item: item) }
                }
            }
            .toolbar { if project.status.editable { Button("Edit") { edit = true } } }
            .sheet(isPresented: $edit) { ProjectEditor(project: project) }
            .sheet(isPresented: $addingSection) { SectionEditor(projectID: id) }
            .sheet(item: $editingSection) { SectionEditor(projectID: id, existing: $0) }
            .sheet(isPresented: $assign) { ProjectYarnSheet(projectID: id) }
            .sheet(isPresented: $finish) { FinishSheet(projectID: id) }
        }
    }

    private func sectionList(_ project: Project) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Sections").font(.system(.title2, design: .serif))
            Text("\(project.sections.filter(\.done).count) of \(project.sections.count) sections marked complete")
                .font(.subheadline).foregroundStyle(StudioStyle.muted)
            ForEach(project.sections) { section in
                HStack {
                    Button {
                        store.project(id) { $0.sectionID = section.id }
                    } label: {
                        Label(section.name, systemImage: section.done ? "checkmark.circle.fill" : "circle")
                    }
                    Spacer()
                    if project.status.editable {
                        Button { editingSection = section } label: { Image(systemName: "pencil").accessibilityLabel("Edit \(section.name)") }
                    }
                }.padding(8)
            }
            if project.status.editable { Button("Add section", systemImage: "plus") { addingSection = true } }
        }
    }
    private func yarnList(_ project: Project) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("Project yarn").font(.system(.title2, design: .serif))
            ForEach(project.lotIDs, id: \.self) { lot in
                let reserved = store.library.inventory.reservations.first { $0.projectID == id && $0.lotID == lot }?.grams ?? 0
                LabeledContent(store.library.label(lot), value: "\(reserved.formatted()) g reserved")
            }
            if project.status.editable { Button("Assign, reserve or record yarn") { assign = true } }
        }
    }
}
struct SectionEditor: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let projectID: UUID
    var existing: ProjectSection?
    @State private var name = ""
    @State private var notes = ""
    @State private var rows: Int?
    @State private var stitches: Int?
    @State private var position = 0
    @State private var done = false
    @State private var delete = false
    var body: some View {
        NavigationStack {
            Form {
                TextField("Section name", text: $name)
                TextField("Target rows", value: $rows, format: .number).keyboardType(.numberPad)
                TextField("Target stitches", value: $stitches, format: .number).keyboardType(.numberPad)
                TextField("Notes", text: $notes, axis: .vertical)
                if existing != nil {
                    Stepper("Position \(position + 1)", value: $position,
                            in: 0...max(0, (store.library.projects.first(where: { $0.id == projectID })?.sections.count ?? 1) - 1))
                    Toggle("Complete", isOn: $done)
                    Button("Delete section", role: .destructive) { delete = true }
                }
            }
            .navigationTitle(existing == nil ? "New section" : "Edit section")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        store.project(projectID) { project in
                            var section = existing ?? ProjectSection(name: name.cleaned)
                            section.name = name.cleaned; section.notes = notes; section.done = done
                            section.expectedRows = rows; section.expectedStitches = stitches
                            if let index = project.sections.firstIndex(where: { $0.id == section.id }) {
                                project.sections.remove(at: index)
                                project.sections.insert(section, at: min(position, project.sections.count))
                            } else {
                                project.sections.append(section)
                                project.sectionID = section.id
                            }
                        }
                        if store.error == nil { dismiss() }
                    }.disabled(name.cleaned.isEmpty || (rows ?? 1) <= 0 || (stitches ?? 1) <= 0)
                }
            }
            .onAppear {
                guard let existing else { return }
                name = existing.name; notes = existing.notes; rows = existing.expectedRows
                stitches = existing.expectedStitches; done = existing.done
                position = store.library.projects.first { $0.id == projectID }?.sections.firstIndex { $0.id == existing.id } ?? 0
            }
            .confirmationDialog("Delete this section and its row history?", isPresented: $delete, titleVisibility: .visible) {
                Button("Delete section", role: .destructive) {
                    store.project(projectID) { project in
                        project.sections.removeAll { $0.id == existing?.id }
                        if project.sectionID == existing?.id { project.sectionID = project.sections.first?.id }
                    }
                    if store.error == nil { dismiss() }
                }
            }
        }
    }
}
struct ProjectYarnSheet: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let projectID: UUID
    @State private var lot: UUID?
    @State private var grams: Double?
    @State private var operation = "Reserve"
    var body: some View {
        NavigationStack {
            Form {
                Picker("Yarn lot", selection: $lot) {
                    Text("Choose a lot").tag(nil as UUID?)
                    ForEach(store.library.lots) { Text(store.library.label($0.id)).tag(Optional($0.id)) }
                }
                if let lot {
                    let inventory = store.library.inventory
                    let held = inventory.reservations.first { $0.projectID == projectID && $0.lotID == lot }?.grams ?? 0
                    Text("\(inventory.available(lot).formatted()) g available · \(held.formatted()) g held for this project")
                }
                Picker("Operation", selection: $operation) {
                    ForEach(["Reserve", "Consume", "Return from frogging"], id: \.self) { Text($0) }
                }
                NumberField(label: operation == "Reserve" ? "Total to reserve in grams (0 releases)" : "Grams", value: $grams)
            }
            .navigationTitle("Project yarn")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        guard let lot, let grams else { return }
                        if store.change({ library in
                            guard grams.isFinite, grams >= 0,
                                  let i = library.projects.firstIndex(where: { $0.id == projectID && $0.status.editable }) else {
                                throw StudioError.invalid("Check the project and quantity.")
                            }
                            if !library.projects[i].lotIDs.contains(lot) { library.projects[i].lotIDs.append(lot) }
                            if operation == "Reserve" {
                                try library.inventory.reserve(lot: lot, project: projectID, grams: grams)
                            } else {
                                try library.record(lotID: lot, projectID: projectID,
                                                   action: operation == "Consume" ? .consume : .frog,
                                                   grams: operation == "Consume" ? -grams : grams)
                            }
                            library.projects[i].modified = Date()
                        }) { dismiss() }
                    }.disabled(lot == nil || grams == nil)
                }
            }
        }
    }
}
struct FinishSheet: View {
    @Environment(StudioStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let projectID: UUID
    @State private var additional: [UUID: Double] = [:]
    var body: some View {
        NavigationStack {
            Form {
                Section {
                    if let project = store.library.projects.first(where: { $0.id == projectID }) {
                        ForEach(project.lotIDs, id: \.self) { lot in
                            VStack(alignment: .leading) {
                                Text(store.library.label(lot))
                                let used = store.library.inventory.entries.filter { $0.projectID == projectID && $0.lotID == lot }
                                    .reduce(0.0) { $0 - $1.grams }
                                Text("\(used.formatted()) g already recorded").font(.caption)
                                NumberField(label: "Additional unrecorded grams", value: Binding(get: { additional[lot] },
                                                                                                  set: { additional[lot] = $0 }))
                            }
                        }
                    }
                } header: { Text("Final yarn use") } footer: {
                    Text("Record any remaining yarn use. Completing the project releases its reservations and saves a care snapshot.")
                }
            }
            .navigationTitle("Complete project")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Complete") {
                        if store.change({ try $0.finish(projectID: projectID, additionalUse: additional) }) { dismiss() }
                    }
                }
            }
        }
    }
}
