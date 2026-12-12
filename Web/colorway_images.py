"""Resolve colorway images from whole, explicitly mapped product catalogs."""

from dataclasses import dataclass
from collections import defaultdict
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlencode, urlsplit
from datetime import datetime, timezone
from threading import Lock
import os


def normalized_name(value):
    value = "".join(ch for ch in unicodedata.normalize("NFKD", value or "") if not unicodedata.combining(ch)).casefold()
    return " ".join(re.findall(r"[^\W_]+", value))


def normalized_code(value):
    return unicodedata.normalize("NFKC", value or "").strip().upper()


@dataclass(frozen=True)
class Catalog:
    provider: str
    source: str
    colors: list
    code_pattern: str = ""
    aliases: dict | None = None
    product_id: str = ""
    policy: dict | None = None


class SourcePolicyRegistry:
    """Operator-approved brand feeds, independent of candidate discovery."""
    def __init__(self, filename, validate_url):
        self.rules = {}
        self.validate_url = validate_url
        if not filename:
            return
        rows = json.loads(Path(filename).read_text(encoding="utf-8-sig"))
        if not isinstance(rows,list) or len(rows) > 50:
            raise ValueError("Invalid colorway source policy list")
        for row in rows:
            if not isinstance(row,dict) or not all(isinstance(row.get(field),str) and row[field].strip()
                    for field in ("brand","searchUrl","permission")):
                raise ValueError("Colorway source policy requires a brand, search URL and permission reference")
            brand = normalized_name(row["brand"])
            endpoint = validate_url(row["searchUrl"])
            domains = [row.get(field) for field in ("productHosts","imageHosts")]
            if not brand or brand in self.rules or urlsplit(endpoint).query or not all(
                    isinstance(hosts,list) and 0 < len(hosts) <= 12 and all(isinstance(host,str) and
                    re.fullmatch(r"[a-z0-9.-]+\.[a-z0-9]+",host) for host in hosts) for hosts in domains):
                raise ValueError("Invalid colorway source policy")
            prefixes = row.get("productPathPrefixes",[])
            if not isinstance(prefixes,list) or any(not isinstance(prefix,str) or not prefix.startswith("/")
                    for prefix in prefixes):
                raise ValueError("Discovery paths must be approved URL path prefixes")
            if row.get("automatedRetrieval") is True and row.get("imageDisplay") is True:
                self.rules[brand] = {**row,"searchUrl":endpoint}

    def for_product(self, product):
        return self.rules.get(normalized_name(product.get("brand")))


class PlatformDetector:
    @staticmethod
    def detect(payload):
        if isinstance(payload.get("variants"),list) and isinstance(payload.get("handle"),str):
            return "shopify"
        if payload.get("complete") is True and isinstance(payload.get("variations"),list) and "id" in payload:
            return "woocommerce"
        if payload.get("@type") in ("Product","ProductGroup") and isinstance(payload.get("hasVariant"),list):
            return "json-ld"
        if payload.get("complete") is True and isinstance(payload.get("colorways"),list):
            return "structured"
        return None


class ProductMappingRegistry:
    """Store verified identity metadata only, and revalidate discovery on use."""
    def __init__(self, filename=None):
        self.path = Path(filename) if filename else None
        self.lock = Lock()
        self.entries = {}
        if self.path and self.path.is_file():
            data = json.loads(self.path.read_text(encoding="utf-8"))
            if isinstance(data,dict):
                self.entries = data

    def get(self, product, endpoint):
        with self.lock:
            entry = self.entries.get(product["id"]) or {}
            return entry.get("manufacturerId") if entry.get("policyEndpoint") == endpoint else None

    def verify(self, product, catalog, endpoint):
        if not self.path:
            return
        with self.lock:
            self.entries.pop(product["id"],None)
            self.entries[product["id"]] = {"manufacturerId":catalog.product_id,"source":catalog.source,
                "adapter":catalog.provider,"policyEndpoint":endpoint,"verifiedAt":datetime.now(timezone.utc).isoformat()}
            if len(self.entries) > 200:
                del self.entries[next(iter(self.entries))]
            temporary = self.path.with_suffix(".tmp")
            temporary.write_text(json.dumps(self.entries,ensure_ascii=False),encoding="utf-8")
            os.replace(temporary,self.path)


class ProductSourceDiscovery:
    def __init__(self, read_json, mappings):
        self.read_json = read_json
        self.mappings = mappings

    def discover(self, product, rule):
        endpoint = rule["searchUrl"]
        params = {"q":product["brand"] + " " + product["name"]}
        if rule.get("retainMappings") is True and (prior := self.mappings.get(product,endpoint)):
            params["productId"] = prior
        data = self.read_json(endpoint + "?" + urlencode(params),None)
        rows = data.get("products",[]) if isinstance(data,dict) else []
        matches = [row for row in rows[:20] if isinstance(row,dict) and
                   normalized_name(row.get("brand")) == normalized_name(product["brand"]) and
                   normalized_name(row.get("name")) == normalized_name(product["name"]) and
                   (not row.get("weight") or normalized_name(row["weight"]) == normalized_name(product.get("weight")))]
        return matches[0] if len(matches) == 1 else None


class ColorwayCatalogProvider:
    """Read a complete product embedded in a licensed brand search feed."""
    def __init__(self, policies, discovery, validate_url, read_jsonld=None, web_fallback=None):
        self.policies, self.discovery, self.validate_url = policies, discovery, validate_url
        self.read_jsonld = read_jsonld
        self.web_fallback = web_fallback

    def supports(self, product):
        return self.policies.for_product(product) is not None

    def load(self, product):
        rule = self.policies.for_product(product)
        found = self.discovery.discover(product,rule)
        if not found:
            if (self.web_fallback and (rule.get("webDiscovery") is True or rule.get("aiDiscovery") is True)
                    and not self.discovery.mappings.get(product,rule["searchUrl"])):
                catalog = self.web_fallback(product,rule)
                if catalog:
                    if rule.get("retainMappings") is True:
                        self.discovery.mappings.verify(product,catalog,rule["searchUrl"])
                    return catalog
            return Catalog("structured",rule["searchUrl"],[])
        source = self.validate_url(found.get("source"))
        if urlsplit(source).hostname not in rule.get("productHosts",[]):
            raise ValueError("Product source is outside the approved policy")
        payload = found["catalog"]
        platform = PlatformDetector.detect(payload)
        key = found.get("productId")
        if not isinstance(key,str) or not key:
            raise ValueError("Manufacturer product identifier is missing")
        if platform == "shopify":
            rows = shopify_colors(payload,{**rule,"productKey":key})
        elif platform == "woocommerce" and str(payload["id"]) == key:
            rows = []
            for variant in payload["variations"]:
                if not isinstance(variant,dict):
                    continue
                color = next((attr.get("option") for attr in variant.get("attributes",[]) if
                    isinstance(attr,dict) and normalized_name(attr.get("name")) ==
                    normalized_name(rule.get("colorOption","Color"))),None)
                image = variant.get("image") or {}
                rows.append({"name":color,"code":variant.get("sku") if rule.get("skuIsColorCode") is True else None,
                    "externalId":str(variant["id"]) if variant.get("id") else None,
                    "image":image.get("src") if isinstance(image,dict) else None})
        elif platform == "json-ld" and self.read_jsonld and (payload.get("productGroupID") or payload.get("sku")) == key:
            rows = self.read_jsonld(payload,source,product["name"],rule.get("imageHosts",[]))
        elif platform == "structured" and payload.get("productId") == key:
            rows = payload["colorways"]
        else:
            raise ValueError("Incomplete catalog or conflicting product identity")
        colors = []
        for row in rows:
            if not isinstance(row,dict):
                continue
            variant = {field:row[field] for field in ("name","code","externalId","ravelryColorwayId") if isinstance(row.get(field),str)}
            try:
                image = self.validate_url(row.get("image"))
                if urlsplit(image).hostname in rule.get("imageHosts",[]):
                    variant["image"] = image
            except ValueError:
                pass
            if variant not in colors and (variant.get("name") or variant.get("code")):
                colors.append(variant)
        catalog = Catalog(platform,source,colors,product_id=key,policy={
            "permission":rule["permission"],"retain":rule.get("retainImageReferences") is True,
            "attribution":rule.get("attribution","")})
        if rule.get("retainMappings") is True:
            self.discovery.mappings.verify(product,catalog,rule["searchUrl"])
        return catalog


class ColorwayImageResolver:
    def __init__(self, adapters):
        self.adapters = adapters

    def supports(self, product):
        return any(adapter.supports(product) for adapter in self.adapters)

    def resolve(self, product, diagnostics=None):
        catalogs = []
        failures = []
        for adapter in self.adapters:
            if adapter.supports(product):
                try:
                    catalogs.append(adapter.load(product))
                except (OSError,ValueError,KeyError,TypeError,AttributeError) as error:
                    failures.append(error)
        if failures and not catalogs:
            raise ValueError("Manufacturer colorway catalog unavailable") from failures[0]
        if diagnostics is not None:
            diagnostics["catalogs"] = [{"provider":catalog.provider,"source":catalog.source,"colorways":len(catalog.colors),
                "manufacturerId":catalog.product_id,"permission":(catalog.policy or {}).get("permission","existing source policy")}
                for catalog in catalogs]
        groups = defaultdict(list)
        conflicts = set()
        for color in product.get("colorways", []):
            matches = [match for catalog in catalogs if (match := match_color(color,catalog,conflicts))]
            if len({match["image"] for match in matches}) > 1:
                conflicts.add(color["id"])
            if matches and len({match["image"] for match in matches}) == 1:
                preferred = next((match for match in matches if match["imageProvenance"]["confidence"] == "high"),matches[0])
                groups[preferred["image"]].append((color["id"],preferred))
        result = {}
        for matches in groups.values():
            # A reused photo cannot resolve several distinct catalog entries by name alone.
            winners = [item for item in matches if item[1]["imageProvenance"]["confidence"] == "high"] or matches
            if len(winners) == 1:
                key, match = winners[0]
                result[key] = match
            elif len(winners) > 1:
                conflicts.update(key for key,_ in winners)
        if diagnostics is not None:
            diagnostics["conflicts"] = len(conflicts.difference(result))
        return result


def match_color(color, catalog, conflicts=None):
    def comparable_code(value):
        code = normalized_code(value)
        match = re.fullmatch(catalog.code_pattern, code) if catalog.code_pattern and code else None
        return str(int(match[1])) if match else code

    code = normalized_code(color.get("code"))
    name = normalized_name(color.get("name"))
    exact = {i for i, row in enumerate(catalog.colors) if code and code == normalized_code(row.get("code"))}
    formatted = {i for i, row in enumerate(catalog.colors)
                 if code and comparable_code(code) == comparable_code(row.get("code"))}
    names = {i for i, row in enumerate(catalog.colors) if name and name == normalized_name(row.get("name"))}
    alias = (catalog.aliases or {}).get(color["id"])
    aliases = {i for i, row in enumerate(catalog.colors)
                if alias and normalized_code(row.get("code")) == normalized_code(alias["code"])}
    if alias and len(aliases) != 1:
        return None
    evidence = [(rows, method, confidence) for rows, method, confidence in (
        ({i for i,row in enumerate(catalog.colors) if row.get("ravelryColorwayId") == color["id"]}, "verified-id", "high"),
        (exact, "exact-code", "high"), (formatted, "manufacturer-code-format", "high"),
        (aliases, "verified-alias", "high"), (names, "normalized-name", "medium"),
    ) if rows]
    if not evidence:
        return None
    choices = set.intersection(*(rows for rows, _, _ in evidence))
    if len(choices) != 1:
        if conflicts is not None:
            conflicts.add(color["id"])
        return None
    index = choices.pop()
    row = catalog.colors[index]
    if not row.get("image"):
        return None
    source_code = normalized_code(row.get("code"))
    if not aliases and catalog.code_pattern and re.fullmatch(catalog.code_pattern,code) and re.fullmatch(
            catalog.code_pattern,source_code) and comparable_code(code) != comparable_code(source_code):
        return None
    _, method, confidence = next((item for item in evidence if len(item[0]) == 1),(None,"code-and-name","high"))
    provenance = {"provider":catalog.provider,"source":catalog.source,"match":method,"confidence":confidence,
                  "sourceCode":row.get("code","")}
    if catalog.policy:
        provenance.update(catalog.policy)
        provenance["manufacturerProductId"] = catalog.product_id
        provenance["retrievedAt"] = datetime.now(timezone.utc).isoformat()
        if row.get("externalId"):
            provenance["externalColorwayId"] = row["externalId"]
    if method == "verified-alias":
        provenance["aliasEvidence"] = alias["evidence"]
    return {"image":row["image"],"imageProvenance":provenance}


class MalabrigoColorwayAdapter:
    def __init__(self, read_product):
        self.read_product = read_product

    def supports(self, product):
        return self.slug(product) is not None

    @staticmethod
    def slug(product):
        source = urlsplit(product["source"])
        if source.hostname != "www.ravelry.com" or normalized_name(product.get("brand")) not in {"malabrigo","malabrigo yarn"}:
            return None
        match = re.fullmatch(r"/yarns/library/malabrigo-yarn-([a-z0-9-]+)",source.path)
        return match[1] if match else None

    def load(self, product):
        slug = self.slug(product)
        source = "https://malabrigoyarn.com/yarns/" + slug
        record = self.read_product(source,slug)
        if normalized_name(record["name"]) != normalized_name(product["name"]):
            raise ValueError("Manufacturer product name does not match the selected yarn")
        colors = record["colorways"]
        prefixes = {match[1] for row in colors if (match := re.fullmatch(r"([A-Z]+)[0-9]+",row["code"]))}
        pattern = rf"(?:{next(iter(prefixes))})?([0-9]+)" if len(prefixes) == 1 else ""
        return Catalog("malabrigo",source,colors,pattern,product_id=slug)


class AuthorizedColorwayAdapter:
    """A verified Ravelry product mapping to a Shopify product or a catalog API."""

    def __init__(self, settings_file, read_json, validate_url, environment=None):
        self.read_json = read_json
        self.validate_url = validate_url
        self.environment = environment or {}
        self.entries = {}
        if not settings_file:
            return
        with Path(settings_file).expanduser().open(encoding="utf-8-sig") as source:
            rows = json.load(source)
        if not isinstance(rows,list) or len(rows) > 100:
            raise ValueError("Colorway mappings must be an array of at most 100 products")
        for row in rows:
            self.add(row)

    def add(self, row):
        if not isinstance(row,dict):
            raise ValueError("Invalid colorway mapping")
        key = row.get("ravelryId")
        if type(key) is not int or key <= 0 or key in self.entries:
            raise ValueError("Colorway mapping requires a unique Ravelry yarn ID")
        for field in ("ravelryPermalink","productKey","permission"):
            if not isinstance(row.get(field),str) or not row[field].strip():
                raise ValueError("Colorway mapping requires " + field)
        source = self.validate_url(row.get("productUrl"))
        provider = row.get("provider")
        if provider == "shopify":
            expected = "/products/" + row["productKey"]
            parsed = urlsplit(source)
            if not parsed.path.rstrip("/").endswith(expected) or parsed.query:
                raise ValueError("Shopify product URL and handle do not match")
            if not isinstance(row.get("colorOption"),str) or not row["colorOption"].strip():
                raise ValueError("Shopify color option name is required")
            endpoint = source.rstrip("/") + ".js"
        elif provider == "structured":
            endpoint = self.validate_url(row.get("catalogUrl"))
        else:
            raise ValueError("Unsupported colorway provider")
        token_name = row.get("apiTokenEnv")
        if token_name is not None and (provider != "structured" or not isinstance(token_name,str) or
                not re.fullmatch(r"STITCH_COLORWAY_TOKEN_[A-Z0-9_]+",token_name) or not self.environment.get(token_name)):
            raise ValueError("Structured colorway API token configuration is invalid")
        hosts = row.get("imageHosts")
        if not isinstance(hosts,list) or not hosts or any(not isinstance(host,str) or
                not re.fullmatch(r"[a-z0-9.-]+\.[a-z0-9]+",host) for host in hosts):
            raise ValueError("Colorway mapping requires authorized image hosts")
        aliases = row.get("aliases",{})
        if not isinstance(aliases,dict) or any(not re.fullmatch(r"[1-9][0-9]*",key) or not isinstance(alias,dict) or
            any(not isinstance(alias.get(field),str) or not alias[field].strip() for field in ("code","evidence"))
            for key,alias in aliases.items()):
            raise ValueError("Colorway aliases require a colorway ID, source code and evidence")
        prefix = row.get("numericCodePrefix")
        if prefix is not None and (not isinstance(prefix,str) or not re.fullmatch(r"[A-Z]{0,12}",prefix)):
            raise ValueError("Invalid manufacturer color code prefix")
        pattern = rf"(?:{prefix})?([0-9]+)" if prefix is not None else ""
        self.entries[key] = {**row,"source":source,"endpoint":endpoint,"pattern":pattern}

    def supports(self, product):
        key = product["id"].removeprefix("ravelry:")
        row = self.entries.get(int(key)) if key.isascii() and key.isdigit() else None
        return bool(row and urlsplit(product["source"]).path == "/yarns/library/" + row["ravelryPermalink"])

    def load(self, product):
        row = self.entries[int(product["id"].split(":")[1])]
        data = self.read_json(row["endpoint"],self.environment.get(row.get("apiTokenEnv")))
        if not isinstance(data,dict):
            raise ValueError("Colorway response is not a product")
        if row["provider"] == "shopify":
            colors = shopify_colors(data,row)
        else:
            if data.get("productId") != row["productKey"] or data.get("complete") is not True or not isinstance(data.get("colorways"),list):
                raise ValueError("Colorway product identity does not match")
            colors = data["colorways"]
        clean = []
        for color in colors:
            if not isinstance(color,dict):
                continue
            name, code = color.get("name") or "",color.get("code") or ""
            if not isinstance(name,str) or not isinstance(code,str) or not (name or code):
                continue
            variant = {"name":name,"code":code}
            try:
                image = self.validate_url(color.get("image"))
                if urlsplit(image).hostname in row["imageHosts"]:
                    variant["image"] = image
            except ValueError:
                pass
            if variant not in clean:
                clean.append(variant)
        return Catalog(row["provider"],row["source"],clean,row["pattern"],row.get("aliases"))


def shopify_colors(data, mapping):
    if data.get("handle") != mapping["productKey"] or not isinstance(data.get("variants"),list):
        raise ValueError("Shopify variant product identity does not match")
    if len(data["variants"]) >= 250:
        raise ValueError("Use a complete structured catalog for products at the Shopify variant limit")
    option = next((row for row in data.get("options",[]) if isinstance(row,dict) and
                   normalized_name(row.get("name")) == normalized_name(mapping["colorOption"])),None)
    position = option.get("position") if option else None
    if position not in {1,2,3}:
        raise ValueError("Shopify color option is missing")
    result = []
    for variant in data["variants"]:
        if not isinstance(variant,dict):
            continue
        image = variant.get("featured_image")
        image = image.get("src") if isinstance(image,dict) else None
        if isinstance(image,str) and image.startswith("//"):
            image = "https:" + image
        result.append({"name":variant.get("option" + str(position)),
                       "code":variant.get("sku") if mapping.get("skuIsColorCode") is True else "",
                       "image":image})
    return result
