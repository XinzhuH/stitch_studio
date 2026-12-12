"""Regression coverage for catalog identity, image association and revalidation."""

import unittest
from urllib.error import HTTPError

from colorway_images import (AuthorizedColorwayAdapter, Catalog, ColorwayCatalogProvider, ColorwayImageResolver,
                            MalabrigoColorwayAdapter, ProductMappingRegistry, ProductSourceDiscovery, SourcePolicyRegistry,
                            match_color)
from ravelry_catalog import RavelryCatalog
from yarn_gateway import public_url


class ColorwayImageTests(unittest.TestCase):
    def setUp(self):
        self.product = {"id":"ravelry:123","source":"https://www.ravelry.com/yarns/library/example",
                        "colorways":[{"id":"7","name":"Aries","code":"002"}]}
        self.mapping = {"ravelryId":123,"ravelryPermalink":"example","productUrl":"https://shop.example/en/products/base",
                        "permission":"Fixture license","productKey":"base","provider":"shopify",
                        "colorOption":"Colour","imageHosts":["cdn.example"],"skuIsColorCode":True,
                        "numericCodePrefix":"BASE"}

    def test_shopify_uses_one_entire_verified_product_and_only_variant_images(self):
        calls = []
        def read(url,token):
            calls.append((url,token))
            return {"handle":"base","images":["https://cdn.example/gallery.jpg"],
                    "options":[{"name":"Size","position":1},{"name":"Colour","position":2}],
                    "variants":[
                        {"option2":"Aries","sku":"BASE002","featured_image":{"src":"//cdn.example/aries.jpg"}},
                        {"option2":"Moss","sku":"BASE010"},
                        {"option2":"Teal","sku":"BASE011","featured_image":{"src":"https://unknown.example/teal.jpg"}},
                    ]}
        adapter = AuthorizedColorwayAdapter(None,read,public_url)
        adapter.add(self.mapping)
        self.product["colorways"].extend([
            {"id":"8","name":"Moss","code":"10"},{"id":"9","name":"Teal","code":"11"}])
        resolver = ColorwayImageResolver([adapter])
        self.assertEqual(resolver.resolve({**self.product,"source":"https://www.ravelry.com/yarns/library/other"}),{})
        self.assertEqual(calls,[])
        matches = resolver.resolve(self.product)
        self.assertEqual(calls,[("https://shop.example/en/products/base.js",None)])
        self.assertEqual(list(matches),["7"])
        self.assertEqual(matches["7"]["image"],"https://cdn.example/aries.jpg")
        self.assertEqual(matches["7"]["imageProvenance"]["match"],"manufacturer-code-format")
        self.assertEqual(matches["7"]["imageProvenance"]["confidence"],"high")

    def test_conflicting_names_and_codes_stay_unresolved(self):
        catalog = Catalog("fixture","https://example.org/yarn",[
            {"name":"Moss","code":"002","image":"https://example.org/a.jpg"},
            {"name":"Aries","code":"003","image":"https://example.org/b.jpg"}],r"([0-9]+)")
        self.assertIsNone(match_color(self.product["colorways"][0],catalog))
        self.assertIsNone(match_color({"id":"7","name":"Aries","code":"9"},catalog))
        duplicate = Catalog("fixture",catalog.source,[*catalog.colors,{**catalog.colors[1],"code":"004"}])
        self.assertIsNone(match_color({"id":"7","name":"aries","code":""},duplicate))

    def test_structured_catalog_requires_complete_response_and_verified_alias(self):
        data = {"productId":"base","complete":True,"colorways":[
            {"name":"Moss","code":"Z2","image":"https://cdn.example/moss.jpg"}]}
        calls = []
        def read(url,token):
            calls.append((url,token))
            return data
        adapter = AuthorizedColorwayAdapter(None,read,public_url,{"STITCH_COLORWAY_TOKEN_TEST":"fixture"})
        mapping = {**self.mapping,"provider":"structured","catalogUrl":"https://api.example/base",
                   "apiTokenEnv":"STITCH_COLORWAY_TOKEN_TEST",
                   "aliases":{"7":{"code":"Z2","evidence":"manufacturer crosswalk fixture"}}}
        with self.assertRaises(ValueError):
            adapter.add({**mapping,"permission":""})
        adapter.add(mapping)
        resolved = ColorwayImageResolver([adapter]).resolve(self.product)["7"]
        self.assertEqual(calls,[("https://api.example/base","fixture")])
        self.assertEqual(resolved["imageProvenance"]["match"],"verified-alias")
        data["complete"] = False
        with self.assertRaises(ValueError):
            adapter.load(self.product)

    def test_brand_feed_discovers_two_products_with_one_policy(self):
        import json
        import tempfile
        from pathlib import Path
        from urllib.parse import parse_qs, urlsplit

        with tempfile.TemporaryDirectory() as directory:
            filename = Path(directory) / "policy.json"
            filename.write_text(json.dumps([{"brand":"Example","searchUrl":"https://api.example/search",
                "productHosts":["shop.example"],"imageHosts":["cdn.example"],"permission":"Fixture agreement",
                "automatedRetrieval":True,"imageDisplay":True,"retainMappings":True}]),encoding="utf-8")
            policies = SourcePolicyRegistry(filename,public_url)
            registry = ProductMappingRegistry(Path(directory) / "mappings.json")
            calls = []
            def read(url, token):
                params = parse_qs(urlsplit(url).query)
                calls.append(params)
                name = params["q"][0].removeprefix("Example ")
                key = name.lower()
                return {"products":[{"brand":"Example","name":name,"productId":key,"source":"https://shop.example/" + key,
                    "catalog":{"productId":key,"complete":True,"colorways":[
                        {"name":"Aries","code":"002","image":"https://cdn.example/" + key + ".jpg"}]}}]}
            resolver = ColorwayImageResolver([ColorwayCatalogProvider(policies,ProductSourceDiscovery(read,registry),public_url)])
            wool = {**self.product,"brand":"Example","name":"Wool"}
            silk = {**wool,"id":"ravelry:124","name":"Silk"}
            self.assertTrue(resolver.resolve(wool)["7"]["image"].endswith("wool.jpg"))
            self.assertTrue(resolver.resolve(silk)["7"]["image"].endswith("silk.jpg"))
            self.assertFalse(resolver.resolve(wool)["7"]["imageProvenance"]["retain"])
            self.assertEqual(calls[-1]["productId"],["wool"])
            self.assertEqual(registry.get(wool,"https://api.example/search"),"wool")

    def test_malabrigo_discovers_unmapped_identity_and_rejects_wrong_product(self):
        adapter = MalabrigoColorwayAdapter(lambda url,slug: {
            "name":"Sock","colorways":[{"name":"Aries","code":"S002","image":"https://cdn.example/sock.jpg"}]})
        sock = {**self.product,"brand":"Malabrigo Yarn","name":"Sock",
                "source":"https://www.ravelry.com/yarns/library/malabrigo-yarn-sock"}
        self.assertTrue(adapter.supports(sock))
        self.assertEqual(ColorwayImageResolver([adapter]).resolve(sock)["7"]["image"],"https://cdn.example/sock.jpg")
        with self.assertRaises(ValueError):
            adapter.load({**sock,"name":"Chunky Sock"})


class RavelryCacheTests(unittest.TestCase):
    def test_etags_revalidate_exact_urls_and_no_store_evicts(self):
        calls = []
        def read(url,etag):
            calls.append((url,etag))
            if etag:
                return 304,{"Cache-Control":"no-store"},None
            return 200,{"ETag":'W/"sample"',"Cache-Control":"private, max-age=0, must-revalidate"},{"id":7}
        controller = RavelryCatalog(read)
        for path in ("/detail?include=colorways","/detail?include=colorways","/detail","/detail?include=colorways"):
            self.assertEqual(controller.get(path),{"id":7})
        self.assertEqual([etag for _,etag in calls],[None,'W/"sample"',None,None])

    def test_retry_after_cools_down_other_requests(self):
        calls = []
        def read(url,etag):
            calls.append(url)
            raise HTTPError(url,429,"limit",{"Retry-After":"20"},None)
        controller = RavelryCatalog(read)
        for path in ("/search?q=one","/search?q=two"):
            with self.assertRaises(HTTPError):
                controller.get(path)
        self.assertEqual(calls,["/search?q=one"])
