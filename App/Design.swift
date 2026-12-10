import SwiftUI
import PhotosUI
import UIKit

enum StudioStyle {
    static let paper = adaptive(0xF6F5F1, 0x20231F)
    static let surface = adaptive(0xFFFFFF, 0x2C312B)
    static let ink = adaptive(0x292D29, 0xF0F1E9)
    static let muted = adaptive(0x596256, 0xB9C3B4)
    static let accent = adaptive(0x4F6849, 0xA9C59F)
    static let soft = adaptive(0xE5EAE0, 0x354030)

    private static func adaptive(_ light: Int, _ dark: Int) -> Color {
        Color(uiColor: UIColor { traits in
            let value = traits.userInterfaceStyle == .dark ? dark : light
            return UIColor(red: CGFloat((value >> 16) & 255) / 255, green: CGFloat((value >> 8) & 255) / 255,
                           blue: CGFloat(value & 255) / 255, alpha: 1)
        })
    }
}

struct StudioPage<Content: View>: View {
    var title: String
    @ViewBuilder var content: Content
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 24) {
                Text(title).font(.largeTitle.weight(.medium).serif()).accessibilityAddTraits(.isHeader)
                content
            }
            .frame(maxWidth: 760, alignment: .leading)
            .padding(20)
            .frame(maxWidth: .infinity)
        }
        .background(StudioStyle.paper)
        .foregroundStyle(StudioStyle.ink)
        .navigationTitle(title)
        .navigationBarTitleDisplayMode(.inline)
    }
}

extension Font {
    func serif() -> Font { self.design(.serif) }
}
struct StudioTile: View {
    var title: String
    var detail: String
    var symbol: String
    var body: some View {
        HStack(spacing: 14) {
            Image(systemName: symbol)
                .font(.title3).foregroundStyle(StudioStyle.accent)
                .frame(width: 40, height: 40)
                .background(StudioStyle.soft, in: RoundedRectangle(cornerRadius: 12))
            VStack(alignment: .leading, spacing: 4) {
                Text(title).font(.headline).foregroundStyle(StudioStyle.ink)
                if !detail.isEmpty { Text(detail).font(.subheadline).foregroundStyle(StudioStyle.muted) }
            }
            Spacer()
            Image(systemName: "chevron.right").font(.footnote.weight(.semibold)).foregroundStyle(StudioStyle.muted)
        }
        .padding(12)
        .background(StudioStyle.surface, in: RoundedRectangle(cornerRadius: 16))
        .accessibilityElement(children: .combine)
    }
}
struct LocalPhoto: View {
    var data: Data?
    var symbol: String
    var body: some View {
        GeometryReader { proxy in
            if let data, let image = UIImage(data: data) {
                Image(uiImage: image).resizable().scaledToFill()
                    .frame(width: proxy.size.width, height: proxy.size.height).clipped()
            } else {
                StudioStyle.soft.overlay(Image(systemName: symbol).font(.largeTitle).foregroundStyle(StudioStyle.accent))
            }
        }
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .accessibilityHidden(true)
    }
}
struct PhotoField: View {
    @Environment(StudioStore.self) private var store
    @Binding var data: Data?
    @State private var item: PhotosPickerItem?
    var body: some View {
        PhotosPicker(selection: $item, matching: .images) {
            Label(data == nil ? "Add photo" : "Replace photo", systemImage: "photo")
        }
        .task(id: item) {
            guard let item else { return }
            do {
                guard let bytes = try await item.loadTransferable(type: Data.self),
                      let image = UIImage(data: bytes) else { throw StudioError.invalid("This image could not be opened.") }
                let scale = min(1, 1200 / max(image.size.width, image.size.height))
                let size = CGSize(width: image.size.width * scale, height: image.size.height * scale)
                let format = UIGraphicsImageRendererFormat()
                format.scale = 1
                data = UIGraphicsImageRenderer(size: size, format: format).image { _ in
                    image.draw(in: CGRect(origin: .zero, size: size))
                }.jpegData(compressionQuality: 0.82)
            } catch {
                if !Task.isCancelled { store.error = error.localizedDescription }
            }
        }
        if data != nil { Button("Remove photo", role: .destructive) { data = nil; item = nil } }
    }
}
struct NumberField: View {
    var label: String
    @Binding var value: Double?
    var body: some View {
        TextField(label, value: $value, format: .number)
            .keyboardType(.numbersAndPunctuation)
            .accessibilityLabel(Text(label))
    }
}
extension String {
    var cleaned: String { trimmingCharacters(in: .whitespacesAndNewlines) }
}
