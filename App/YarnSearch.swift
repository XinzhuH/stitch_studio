import Foundation

struct YarnSearchResult: Decodable, Identifiable, Sendable {
    let id: String
    let brand: String?
    let name: String
    let source: URL
    let grams: Double?
    let meters: Double?
}
typealias YarnProductDetails = YarnSearchResult

protocol YarnSearchProvider: Sendable {
    func search(query: String) async throws -> [YarnSearchResult]
    func fetchProduct(identifier: String) async throws -> YarnProductDetails
}

struct AuthorizedYarnProvider: YarnSearchProvider {
    let endpoint: URL
    func search(query: String) async throws -> [YarnSearchResult] {
        guard !query.cleaned.isEmpty else { return [] }
        let values: [YarnSearchResult] = try await request(path: "search", item: .init(name: "q", value: query))
        var seen = Set<String>()
        return values.filter { result in
            valid(result) && seen.insert((result.source.absoluteString + result.name).lowercased()).inserted
        }
    }
    func fetchProduct(identifier: String) async throws -> YarnProductDetails {
        let result: YarnSearchResult = try await request(path: "product", item: .init(name: "id", value: identifier))
        guard valid(result), result.id == identifier else { throw StudioError.invalid("The provider returned invalid product details.") }
        return result
    }
    private func valid(_ result: YarnSearchResult) -> Bool {
        let validQuantity: (Double?) -> Bool = { $0.map { $0.isFinite && $0 > 0 } ?? true }
        return !result.id.isEmpty && !result.name.cleaned.isEmpty && result.source.scheme == "https" &&
            result.source.host != nil && validQuantity(result.grams) && validQuantity(result.meters)
    }
    private func request<Value: Decodable>(path: String, item: URLQueryItem) async throws -> Value {
        guard endpoint.scheme == "https", endpoint.host != nil, endpoint.user == nil, endpoint.password == nil,
              var url = URLComponents(url: endpoint.appending(path: path), resolvingAgainstBaseURL: false) else {
            throw StudioError.invalid("Configure an authorized HTTPS yarn endpoint in Settings.")
        }
        url.queryItems = [item]
        guard let target = url.url else { throw StudioError.invalid("Invalid yarn endpoint.") }
        var request = URLRequest(url: target, cachePolicy: .reloadIgnoringLocalCacheData, timeoutInterval: 20)
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        let (data, response) = try await URLSession.shared.data(for: request)
        guard let http = response as? HTTPURLResponse, (200..<300).contains(http.statusCode),
              http.url?.scheme == "https", data.count <= 2_000_000 else {
            throw StudioError.invalid("The authorized yarn provider did not return a usable response.")
        }
        return try JSONDecoder().decode(Value.self, from: data)
    }
}
