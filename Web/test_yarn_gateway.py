import json
import tempfile
import unittest
from pathlib import Path
from urllib.error import HTTPError
from urllib.parse import parse_qs, urlsplit

from yarn_gateway import Gateway, LookupError, parse_product, public_url


SOURCE = "https://brand.example/products/wool"
PRODUCT = {
    "@type":"Product","url":SOURCE,"name":"Pure Wool","brand":{"name":"Test Brand"},
    "weight":{"value":500,"unitCode":"GRM"},
    "additionalProperty":[{"name":"Skein weight","value":"50","unitText":"g"},
                          {"name":"Skein length","value":"120 yards"},
                          {"name":"Yarn weight","value":"DK"}]
}


def page(product=PRODUCT, visible=""):
    return f'<script type="application/ld+json">{json.dumps(product)}</script><p>{visible}</p>'


class GatewayTests(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.settings_file = Path(temporary.name) / "authorized.json"
        self.settings_file.write_text(json.dumps([
            {"base":"https://brand.example/products/","kind":"manufacturer","permission":"fixture authorization",
             "pages":[SOURCE],"allowAI":True},
            {"base":"https://retail.example/yarn/","kind":"retailer","permission":"fixture authorization"}
        ]))
        self.config = {"STITCH_YARN_SOURCES":str(self.settings_file)}

    def test_product_weight_does_not_use_shipping_weight(self):
        record = {"source":SOURCE}
        parse_product(page(),record)
        self.assertEqual(record["grams"],50)
        self.assertAlmostEqual(record["meters"],109.728)
        self.assertEqual(record["weight"],"DK")
        self.assertEqual(record["evidence"]["grams"]["method"],"JSON-LD")
        record = {"source":SOURCE}
        parse_product(page({**PRODUCT,"additionalProperty":[]}),record)
        self.assertNotIn("grams",record)

    def test_missing_or_conflicting_specs_remain_unknown(self):
        record = {"source":SOURCE}
        parse_product(page(visible="Skein weight: 100 g."),record)
        self.assertNotIn("grams",record)
        self.assertEqual(record["conflicts"],["grams"])
        record = {"source":SOURCE}
        parse_product(page([PRODUCT,{**PRODUCT,"url":"https://brand.example/products/dk"}]),record)
        self.assertEqual(record["name"],"Pure Wool")

    def test_permission_path_is_checked_on_search_and_details(self):
        gateway = Gateway(self.config,read_page=lambda url:page())
        found = gateway.search(SOURCE)["results"]
        self.assertTrue(found[0]["discovery"])
        record = gateway.detail(found[0]["id"])
        self.assertEqual(record["name"],"Pure Wool")
        self.assertEqual(record["kind"],"manufacturer")
        with self.assertRaises(LookupError):
            gateway.search("https://retail.example/account")
        with self.assertRaises(LookupError):
            public_url("https://brand.example/products/%2e%2e/admin")
        with self.assertRaises(LookupError):
            public_url("https://private@brand.example/products/wool")
        self.assertEqual(gateway.status()["manufacturers"],1)

    def test_discovery_and_ravelry_failure_are_independent(self):
        calls = []
        def upstream(url, headers):
            calls.append((url,headers))
            if url.startswith("https://api.ravelry.com/"):
                raise HTTPError(url,401,"unauthorized",{},None)
            return {"web":{"results":[{"url":SOURCE},{"url":"https://retail.example/yarn/wool"},
                                      {"url":"https://unknown.example/yarn/wool"}]}}
        gateway = Gateway({**self.config,"RAVELRY_ACCESS_KEY":"test",
                           "RAVELRY_PERSONAL_KEY":"test","BRAVE_SEARCH_API_KEY":"test"},request=upstream)
        response = gateway.search("wool")
        self.assertEqual([item["kind"] for item in response["results"]],["manufacturer","retailer"])
        self.assertEqual(response["warnings"],["Ravelry 查询失败（HTTP 401）。"])
        brave = next(url for url, headers in calls if "X-Subscription-Token" in headers)
        self.assertIn("site:brand.example",parse_qs(urlsplit(brave).query)["q"][0])

    def test_ravelry_details_validate_id_and_normalize_units(self):
        yarn = {"id":7,"name":"Wool","permalink":"brand-wool","yarn_company_name":"Brand","grams":50,"yardage":120}
        def upstream(url,headers):
            return {"yarns":[yarn]} if "search.json" in url else {"yarn":yarn}
        gateway = Gateway({"RAVELRY_ACCESS_KEY":"test","RAVELRY_PERSONAL_KEY":"test"},request=upstream)
        item = gateway.search("Wool")["results"][0]
        self.assertEqual(item["id"],"ravelry:7")
        self.assertAlmostEqual(gateway.detail(item["id"])["meters"],109.728)
        self.assertEqual(gateway.search(item["source"])["results"][0]["id"],item["id"])
        with self.assertRaises(LookupError):
            gateway.detail("ravelry:8")

    def test_brave_key_alone_discovers_official_links_without_fetching(self):
        def read_page(url):
            self.fail("Unauthorized product HTML must not be fetched")
        gateway = Gateway({"BRAVE_SEARCH_API_KEY":"fixture"},request=lambda *args: {"web":{"results":[
            {"url":"https://www.yarnspirations.com/products/example","title":"Example Yarn"},
            {"url":"https://unauthorized-shop.example/products/example","title":"Other Yarn"}
        ]}},read_page=read_page)
        self.assertTrue(gateway.status()["brave"])
        found = gateway.search("example yarn")["results"]
        self.assertEqual(len(found),1)
        self.assertTrue(found[0]["linkOnly"])
        with self.assertRaises(LookupError):
            gateway.detail(found[0]["id"])

    def test_variant_images_and_prices_are_explicit(self):
        schema = {"@type":"ProductGroup","url":SOURCE,"name":"Pure Wool",
                  "image":"https://cdn.example/generic.jpg",
                  "offers":{"@type":"AggregateOffer","lowPrice":"7","priceCurrency":"USD"},
                  "hasVariant":[
                      {"@type":"Product","color":"Blue","image":"https://cdn.example/blue.jpg",
                       "additionalProperty":[{"name":"Shade code","value":"B1"}],
                       "offers":{"@type":"Offer","price":"8.50","priceCurrency":"USD"}},
                      {"@type":"Product","color":"Green","image":"https://other.example/green.jpg",
                       "offers":[{"@type":"Offer","price":"7","priceCurrency":"USD"},
                                 {"@type":"Offer","price":"10","priceCurrency":"USD"}]},
                      {"@type":"Product","color":"Red"}]}
        record = {"source":SOURCE}
        parse_product(page(schema),record,("cdn.example",))
        self.assertNotIn("price",record)
        blue,green,red = record["colorways"]
        self.assertEqual(blue["code"],"B1")
        self.assertEqual(blue["image"],"https://cdn.example/blue.jpg")
        self.assertEqual(blue["price"],{"amount":8.5,"currency":"USD"})
        self.assertNotIn("image",green)
        self.assertIsNone(green["price"])
        self.assertNotIn("image",red)
        record = {"source":SOURCE}
        parse_product(page(schema),record)
        self.assertNotIn("image",record["colorways"][0])

    def test_ai_opt_in_and_verbatim_quote_only(self):
        schema = {**PRODUCT,"additionalProperty":[]}
        sent = []
        def upstream(url,headers,payload):
            sent.append(payload)
            result = {"grams":"Net weight: 50 g","meters":"Skein length: 400 m"}
            return {"status":"completed","output":[{"type":"message","content":[
                {"type":"output_text","text":json.dumps(result)}]}]}
        gateway = Gateway({**self.config,"OPENAI_API_KEY":"test","STITCH_OPENAI_MODEL":"test"},request=upstream,
                          read_page=lambda url:page(schema,visible="Net weight: 50 g"))
        item_id = gateway.search(SOURCE)["results"][0]["id"]
        self.assertNotIn("grams",gateway.detail(item_id))
        self.assertEqual(sent,[])
        item = gateway.detail(item_id,ai=True)
        self.assertEqual(item["grams"],50)
        self.assertNotIn("meters",item)
        self.assertFalse(sent[0]["store"])
        self.assertTrue(sent[0]["text"]["format"]["strict"])


if __name__ == "__main__":
    unittest.main()
