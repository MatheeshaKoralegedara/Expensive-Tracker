"""Power on configured Aiven services when they are powered off."""

import json
import os
import sys
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen


API_BASE_URL = "https://api.aiven.io/v1"


def request_json(url, token, method="GET", body=None):
    data = None if body is None else json.dumps(body).encode("utf-8")
    request = Request(
        url,
        data=data,
        method=method,
        headers={
            "Authorization": f"aivenv1 {token}",
            "Content-Type": "application/json",
        },
    )
    with urlopen(request, timeout=30) as response:
        return json.loads(response.read().decode("utf-8"))


def main():
    token = os.environ.get("AIVEN_TOKEN", "").strip()
    project = os.environ.get("AIVEN_PROJECT", "").strip()
    services = [
        service.strip()
        for service in os.environ.get("AIVEN_SERVICES", "").split(",")
        if service.strip()
    ]
    missing = [
        name
        for name, value in (
            ("AIVEN_TOKEN", token),
            ("AIVEN_PROJECT", project),
            ("AIVEN_SERVICES", services),
        )
        if not value
    ]
    if missing:
        print("Missing required environment variable(s): " + ", ".join(missing), file=sys.stderr)
        return 1

    failed = False
    for service in services:
        url = f"{API_BASE_URL}/project/{project}/service/{service}"
        try:
            result = request_json(url, token)
            state = result["service"]["state"]
            print(f"{service}: current state is {state}.")
            if state == "POWEROFF":
                request_json(url, token, method="PUT", body={"powered": True})
                print(f"{service}: power-on request sent.")
            else:
                print(f"{service}: no action needed.")
        except HTTPError as error:
            print(f"{service}: HTTP error {error.code}: {error.reason}", file=sys.stderr)
            failed = True
        except (URLError, TimeoutError, OSError, ValueError, KeyError, TypeError) as error:
            print(f"{service}: API request failed: {error}", file=sys.stderr)
            failed = True

    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main())
