"""Private conditional requests to the Ravelry read-only catalog."""

from collections import OrderedDict
from concurrent.futures import Future
from datetime import datetime, timezone
from email.utils import parsedate_to_datetime
from threading import Lock
from time import monotonic
from urllib.error import HTTPError
import json


class RavelryCatalog:
    def __init__(self, request):
        self.request = request
        self.cache = OrderedDict()
        self.inflight = {}
        self.lock = Lock()
        self.retry_at = 0

    def get(self, url):
        with self.lock:
            pending = self.inflight.get(url)
            if pending is None:
                if monotonic() < self.retry_at:
                    raise HTTPError(url, 429, "Ravelry cooldown", {}, None)
                pending = Future()
                self.inflight[url] = pending
                cached = self.cache.get(url)
                owner = True
            else:
                owner = False
        if not owner:
            return pending.result()
        try:
            status, headers, body = self.request(url, cached[0] if cached else None)
            if status == 304 and cached:
                body = cached[1]
            elif status != 200:
                raise ValueError("Ravelry returned an unexpected status")
            with self.lock:
                if "no-store" not in headers.get("Cache-Control", "").lower() and (status == 304 or headers.get("ETag")):
                    self.cache[url] = (headers.get("ETag") or cached[0], body)
                    self.cache.move_to_end(url)
                    if len(self.cache) > 64:
                        self.cache.popitem(last=False)
                else:
                    self.cache.pop(url, None)
            pending.set_result(body)
            return body
        except BaseException as error:
            if isinstance(error, HTTPError) and error.code == 429:
                retry = error.headers.get("Retry-After", "") if error.headers else ""
                try:
                    delay = int(retry)
                except ValueError:
                    try:
                        delay = (parsedate_to_datetime(retry) - datetime.now(timezone.utc)).total_seconds()
                    except (ValueError, TypeError, OverflowError):
                        delay = 5
                with self.lock:
                    self.retry_at = max(self.retry_at, monotonic() + max(1, delay))
            pending.set_exception(error)
            raise
        finally:
            with self.lock:
                self.inflight.pop(url, None)


def read_ravelry(opener, request, limit):
    try:
        with opener.open(request, timeout=7) as response:
            data = response.read(limit + 1)
            if len(data) > limit:
                raise ValueError("Ravelry response exceeds the size limit")
            return response.status, response.headers, json.loads(data)
    except HTTPError as error:
        if error.code == 304:
            with error:
                return 304, error.headers, None
        raise
