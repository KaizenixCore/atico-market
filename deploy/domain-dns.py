"""Provision missing shop hostnames, leaving existing CDN routes in place."""
import getpass
import ipaddress
import json
import os
import re
import shutil
import subprocess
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


def zone_nameservers(zone):
    # Use the server's resolver first, including on networks without public DoH.
    if shutil.which("node"):
        probe = subprocess.run(["node", "--input-type=module", "-e", """
            import { Resolver } from "node:dns/promises";
            const resolver = new Resolver({timeout: 2000, tries: 2});
            try { console.log(JSON.stringify(await resolver.resolveNs(process.argv[1]))) }
            catch (e) { if (["ENOTFOUND","ENODATA"].includes(e.code)) console.log("[]"); else process.exitCode = 1 }
        """, zone], capture_output=True, text=True, timeout=12)
        if probe.returncode == 0:
            return [ns.lower().rstrip(".") for ns in json.loads(probe.stdout)]
    elif shutil.which("dig"):
        probe = subprocess.run(["dig", "+time=2", "+tries=1", "+noall", "+comments", "+answer", zone, "NS"],
                               capture_output=True, text=True, timeout=8)
        if probe.returncode == 0 and re.search(r"status: (NOERROR|NXDOMAIN),", probe.stdout):
            return [m.lower().rstrip(".") for m in re.findall(
                rf"^{re.escape(zone)}[.]\s+\d+\s+IN\s+NS\s+(\S+)", probe.stdout, re.I | re.M)]
    answer = api("https://dns.google/resolve?" + urlencode({"name": zone, "type": "NS"}))
    if answer["Status"] not in (0, 3):
        raise ValueError(f"بررسی DNS برای {zone} ناموفق بود.")
    return [rr["data"].lower().rstrip(".") for rr in answer.get("Answer", [])
            if rr["type"] == 2 and rr["name"].lower().rstrip(".") == zone]


def authority(name):
    labels = name.split(".")
    for start in range(len(labels) - 1):
        zone = ".".join(labels[start:])
        ns = zone_nameservers(zone)
        if ns:
            for provider, suffixes in [("ArvanCloud", (".arvancdn.ir", ".arvancloud.ir")),
                                       ("Cloudflare", (".ns.cloudflare.com",))]:
                if all(server.endswith(suffixes) for server in ns):
                    return provider, zone
            break
    raise ValueError(f"ساخت خودکار رکورد برای سرویس DNS دامنهٔ {name} در دسترس نیست.")


def connected_ancestor(name):
    """Nearest parent hostname that already resolves to a live route.

    A domain whose apex points at the server can host the shop and the panel
    without creating any DNS record or asking for provider credentials.
    """
    labels = name.split(".")
    for start in range(1, len(labels) - 1):
        candidate = ".".join(labels[start:])
        if resolves(candidate):
            return candidate
    return None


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
    from contextlib import redirect_stdout

    request = json.load(sys.stdin)
    names = list(dict.fromkeys(request["names"]))
    for name in names:
        if not re.fullmatch(r"(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}", name):
            raise ValueError("نام دامنه معتبر نیست.")
    pending = []
    for name in names:
        if resolves(name):
            continue
        if request.get("mode") == "status":
            print(json.dumps({"pending": name}))
            return
        pending.append(name)
    if not pending:
        print("{}")
        return

    fields = {"Cloudflare": "ATICO_CF_API_TOKEN", "ArvanCloud": "ATICO_ARVAN_API_KEY"}
    ready = []
    needs_key = []
    unsupported = []
    for name in pending:
        try:
            provider, zone = authority(name)
        except ValueError as error:
            unsupported.append(str(error))
            continue
        key = os.environ.get(fields[provider])
        ip = request.get("ip") or os.environ.get("ATICO_ORIGIN_IP")
        if "key" in request:
            if (request.get("provider"), request.get("zone")) == (provider, zone):
                key, ip = request["key"], request.get("ip")
        try:
            origin = ipaddress.ip_address(ip or "")
        except ValueError:
            origin = None
        if key and origin and origin.is_global and not origin.is_multicast:
            ready.append((provider, zone, name, origin, key))
        else:
            if "key" in request:
                raise ValueError("IP عمومی مبدا و کلید DNS معتبر لازم است.")
            needs_key.append((provider, zone, name))

    if needs_key or unsupported:
        # The storefront often already resolves through the apex/zone domain.
        # Reuse that live hostname automatically instead of requesting a key.
        fallback = (names[0] if names[0] not in pending else connected_ancestor(pending[0]))
        if fallback:
            provider, zone, first = needs_key[0] if needs_key else (None, None, pending[0])
            print(json.dumps({"names": names, "name": pending[0], "zone": zone or "",
                              "provider": provider or "", "hasKey": False, "fallback": fallback}))
            return
        if unsupported:
            raise ValueError(unsupported[0])
        provider, zone, first = needs_key[0]
        print(json.dumps({"names": names, "name": first, "zone": zone, "provider": provider,
                          "hasKey": False}))
        return

    with redirect_stdout(sys.stderr):
        for provider, zone, name, origin, key in ready:
            create_missing(provider, zone, name, origin, key)
    print(json.dumps({"submitted": pending}))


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
