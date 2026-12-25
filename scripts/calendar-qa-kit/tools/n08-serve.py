#!/usr/bin/env python3
"""Serve one fresh synthetic Calendar subscription on loopback for manual QA."""

import secrets
import sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path


def subscription_bytes(token):
    fixture = Path(__file__).resolve().parent.parent / "fixtures" / "read-only.ics"
    content = fixture.read_bytes()
    old_uid = b"\r\nUID:readonly@omd-home.invalid\r\n"
    if (
        not content.startswith(b"BEGIN:VCALENDAR\r\n")
        or not content.endswith(b"END:VCALENDAR\r\n")
        or content.count(b"BEGIN:VEVENT\r\n") != 1
        or content.count(old_uid) != 1
    ):
        raise ValueError("The checked synthetic read-only fixture is not valid.")
    new_uid = "\r\nUID:readonly-{}@omd-home.invalid\r\n".format(token).encode("ascii")
    return content.replace(old_uid, new_uid)


def subscription_handler(route, content):
    class SubscriptionHandler(BaseHTTPRequestHandler):
        def respond(self, include_body):
            # No URL-to-filesystem translation, listing, redirect, or query alias.
            if self.path != route:
                self.send_response(404)
                self.send_header("Content-Length", "0")
                self.end_headers()
                return
            self.send_response(200)
            self.send_header("Content-Type", "text/calendar; charset=utf-8")
            self.send_header("Content-Length", str(len(content)))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()
            if include_body:
                self.wfile.write(content)

        def do_GET(self):
            self.respond(True)

        def do_HEAD(self):
            self.respond(False)

        def log_message(self, _format, *args):
            # Calendar requests and their paths need no persistent server log.
            pass

    return SubscriptionHandler


def main():
    if len(sys.argv) != 1:
        print("Usage: n08-serve.py (no arguments)", file=sys.stderr)
        return 2
    token = secrets.token_hex(6)
    route = "/omd-qa-{}/read-only.ics".format(token)
    try:
        content = subscription_bytes(token)
        with ThreadingHTTPServer(("127.0.0.1", 0), subscription_handler(route, content)) as server:
            port = server.server_address[1]
            print("Subscription URL: http://127.0.0.1:{}{}".format(port, route), flush=True)
            print("Subscription name: OMD QA Read Only {}".format(token), flush=True)
            print("Use this NEW URL/name in Calendar → File → New Calendar Subscription.", flush=True)
            print("Keep old subscriptions and evidence. This server does not access Calendar.", flush=True)
            print("Keep this window open. Ctrl+C stops only this synthetic subscription server.", flush=True)
            try:
                server.serve_forever()
            except KeyboardInterrupt:
                print("\nSynthetic subscription server stopped.", flush=True)
        return 0
    except (OSError, ValueError) as error:
        print("N08 server stopped before subscribing: {}".format(error), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
