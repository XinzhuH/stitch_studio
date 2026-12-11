"""Resolve colorway images from whole, explicitly mapped product catalogs."""

from dataclasses import dataclass
from collections import defaultdict
import json
from pathlib import Path
import re
import unicodedata
from urllib.parse import urlsplit


def normalized_name(value):
    value = unicodedata.normalize("NFKC", value or "").casefold()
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


class ColorwayImageResolver:
    def __init__(self, adapters):
        self.adapters = adapters

    def supports(self, product):
        return any(adapter.supports(product) for adapter in self.adapters)

    def resolve(self, product):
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
        groups = defaultdict(list)
        for color in product.get("colorways", []):
            matches = [match for catalog in catalogs if (match := match_color(color, catalog))]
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
        return result


def match_color(color, catalog):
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
        (exact, "exact-code", "high"), (aliases, "verified-alias", "high"),
        (formatted, "manufacturer-code-format", "high"), (names, "normalized-name", "medium"),
    ) if rows]
    if not evidence:
        return None
    choices = set.intersection(*(rows for rows, _, _ in evidence))
    if len(choices) != 1:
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
    if method == "verified-alias":
        provenance["aliasEvidence"] = alias["evidence"]
    return {"image":row["image"],"imageProvenance":provenance}


class MalabrigoColorwayAdapter:
    # Product-level mappings checked against the manufacturer's own product pages.
    products = {"ravelry:62569":("malabrigo-yarn-rios","rios","RIO"),
                "ravelry:74654":("malabrigo-yarn-arroyo","arroyo","AR")}

    def __init__(self, read_product):
        self.read_product = read_product

    def supports(self, product):
        mapping = self.products.get(product["id"])
        return bool(mapping and urlsplit(product["source"]).path == "/yarns/library/" + mapping[0])

    def load(self, product):
        _, slug, prefix = self.products[product["id"]]
        source = "https://malabrigoyarn.com/yarns/" + slug
        colors = self.read_product(source,slug)
        return Catalog("malabrigo",source,colors,rf"(?:{prefix})?([0-9]+)")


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
