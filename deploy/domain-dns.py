"""Provision missing shop hostnames, leaving existing CDN routes in place."""
import getpass
import ipaddress
import json
import os
import re
import socket
import sys
import time
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args):
        return None


def api(url, token=None, body=None):
    headers = {"Accept": "application/json"}
    if token:
        headers["Authorization"] = token
    data = None
    if body is not None:
        data = json.dumps(body).encode()
        headers["Content-Type"] = "application/json"
    request = Request(url, data=data, headers=headers)
    with build_opener(NoRedirect()).open(request, timeout=15) as response:
        return json.load(response)


def resolves(name):
    try:
        return bool(socket.getaddrinfo(name, 80, type=socket.SOCK_STREAM))
    except socket.gaierror as err:
        if err.errno in (socket.EAI_NONAME, socket.EAI_NODATA):
            return False
        raise


def authority(name):
    labels = name.split(".")
    for start in range(len(labels) - 1):
        zone = ".".join(labels[start:])
        answer = api("https://dns.google/resolve?" + urlencode({"name": zone, "type": "NS"}))
        if answer["Status"] not in (0, 3):
            raise ValueError(f"بررسی DNS برای {zone} ناموفق بود.")
        ns = [rr["data"].lower().rstrip(".") for rr in answer.get("Answer", [])
              if rr["type"] == 2 and rr["name"].lower().rstrip(".") == zone]
        if ns:
            for provider, suffixes in [("ArvanCloud", (".arvancdn.ir", ".arvancloud.ir")),
                                       ("Cloudflare", (".ns.cloudflare.com",))]:
                if all(server.endswith(suffixes) for server in ns):
                    return provider, zone
            break
    raise ValueError(f"ساخت خودکار رکورد برای سرویس DNS دامنهٔ {name} در دسترس نیست.")


def create_missing(provider, zone, name, origin, key):
    kind = "A" if origin.version == 4 else "AAAA"
    if provider == "Cloudflare":
        auth = "Bearer " + key
        base = "https://api.cloudflare.com/client/v4/zones"
        zones = api(base + "?" + urlencode({"name": zone}), auth)["result"]
        if len(zones) != 1 or zones[0]["name"] != zone:
            raise ValueError(f"توکن به ناحیهٔ {zone} دسترسی ندارد.")
        records = base + "/" + zones[0]["id"] + "/dns_records"
        existing = api(records + "?" + urlencode({"name": name}), auth)["result"]
        apex = api(records + "?" + urlencode({"name": zone}), auth)["result"]
        proxy = any(r.get("proxied") for r in apex if r["type"] in ("A", "AAAA", "CNAME"))
        body = {"name": name, "type": kind, "content": str(origin), "ttl": 1, "proxied": proxy}
    else:
        auth = "Apikey " + key
        records = f"https://napi.arvancloud.ir/cdn/4.0/domains/{zone}/dns-records"
        items = []
        page = 1
        while True:
            result = api(records + f"?page={page}&per_page=100", auth)
            items.extend(result["data"])
            if page >= result["meta"]["last_page"]:
                break
            page += 1
        relative = name[:-(len(zone) + 1)] if name != zone else "@"
        existing = [r for r in items if r["name"].lower().rstrip(".") in (relative, name)]
        proxy = any(r.get("cloud") for r in items if r["name"] in ("@", zone)
                    and r["type"].lower() in ("a", "aaaa", "cname"))
        body = {"name": relative, "type": kind.lower(), "value": [{"ip": str(origin)}],
                "ttl": 120, "cloud": proxy}

    if any(r["type"].upper() in ("A", "AAAA", "CNAME", "ANAME", "NS") for r in existing):
        print(f"رکورد {name} در حساب موجود است؛ در انتظار انتشار DNS.", flush=True)
        return
    reply = api(records, auth, body)
    if reply.get("success") is False or reply.get("errors") or not (reply.get("data") or reply.get("result")):
        raise ValueError(f"سرویس DNS ایجاد رکورد {name} را تأیید نکرد.")
    print(f"رکورد {kind} برای {name} ثبت شد. پراکسی: {proxy}", flush=True)


def main(mode, names):
    keys = {}
    pending = []
    for name in dict.fromkeys(names):
        if not re.fullmatch(r"[a-z0-9.-]{1,253}", name):
            raise ValueError("نام دامنه معتبر نیست.")
        if resolves(name):
            continue
        provider, zone = authority(name)
        env_key = "ATICO_ARVAN_API_KEY" if provider == "ArvanCloud" else "ATICO_CF_API_TOKEN"
        key = keys.get((provider, zone)) or os.environ.get(env_key)
        if not key:
            if mode != "repair" or not sys.stdin.isatty():
                raise ValueError(f"{name} در DNS پاسخ ندارد. برای ثبت آن با {provider} فرمان --docker --repair-domain را در سرور اجرا کن.")
            key = getpass.getpass(f"کلید API محدود به ویرایش DNS در {provider} برای {zone}: ").strip()
        if not key:
            raise ValueError("کلید API وارد نشد.")
        keys[provider, zone] = key
        ssh = os.environ.get("SSH_CONNECTION", "").split()
        address = os.environ.get("ATICO_ORIGIN_IP") or (ssh[2] if len(ssh) == 4 else "")
        if not address or not ipaddress.ip_address(address).is_global:
            if mode != "repair" or not sys.stdin.isatty():
                raise ValueError("IP عمومی مبدا را با ATICO_ORIGIN_IP مشخص کن.")
            address = input(f"IP عمومی سرور برای {name}: ").strip()
        ip = ipaddress.ip_address(address)
        if not ip.is_global:
            raise ValueError("IP عمومی مبدا لازم است.")
        create_missing(provider, zone, name, ip, key)
        pending.append(name)
    if pending:
        for _ in range(60):
            pending = [name for name in pending if not resolves(name)]
            if not pending:
                return
            time.sleep(5)
        raise ValueError("انتشار DNS هنوز کامل نشده است. همین فرمان بازیابی را تکرار کن: " + ", ".join(pending))


def wizard():
    request = json.load(sys.stdin)
    for name in request["names"]:
        if not re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", name):
            raise ValueError("نام دامنه معتبر نیست.")
        if resolves(name):
            continue
        provider, zone = authority(name)
        if "key" not in request:
            print(json.dumps({"name": name, "zone": zone, "provider": provider}))
            return
        if (provider, zone, name) != (request["provider"], request["zone"], request["name"]):
            raise ValueError("سرویس DNS تغییر کرده است. دامنه را دوباره بررسی کن.")
        origin = ipaddress.ip_address(request["ip"])
        if not origin.is_global:
            raise ValueError("IP عمومی مبدا لازم است.")
        # Keep stdout exclusively for the JSON response sent to the browser.
        from contextlib import redirect_stdout
        with redirect_stdout(sys.stderr):
            create_missing(provider, zone, name, origin, request["key"])
        print(json.dumps({"submitted": name}))
        return
    print("{}")


if __name__ == "__main__":
    try:
        if sys.argv[1] == "wizard":
            wizard()
        else:
            main(sys.argv[1], sys.argv[2:])
    except HTTPError as error:
        sys.exit(f"سرویس {error.url.split('/')[2]} درخواست را با HTTP {error.code} رد کرد.")
    except (ValueError, KeyError, OSError, URLError) as error:
        sys.exit(f"DNS: {error}")
