#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# Which pages are slow (2026-12-19, "faster pages"): reads nginx's access log (JSON lines, see
# docker/nginx/nginx.conf) and prints, per page or API route, how many requests it had and how
# long they took: the median (p50), the slowest 5 % (p95), the slowest one, and the app's own share
# (p95 app: the time Next.js took, without the visitor's network). Slugs, usernames, order codes
# and ids are grouped (/filmes/[slug], /u/[nome], …). Static files, images and live streams
# (events, overlay) are left out.
#
#   sudo /opt/wiskiflix/scripts/ops/slow-pages.sh            # last 24 hours, top 25
#   sudo /opt/wiskiflix/scripts/ops/slow-pages.sh 7d 40      # last 7 days, top 40
#
# Docker keeps about 30 MB of nginx log (3 × 10 MB), so "7d" means "as far back as it goes".
# Needs jq (installed by server-setup.sh). Times are in milliseconds.
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
since="${1:-24h}"
top="${2:-25}"
[[ "$since" =~ ^[0-9]+[smhd]$ ]] || { echo "usage: $0 [24h|7d|90m] [top]"; exit 2; }
[[ "$top" =~ ^[0-9]+$ ]] || { echo "usage: $0 [24h|7d|90m] [top]"; exit 2; }
# docker understands h/m/s; turn days into hours
if [[ "$since" == *d ]]; then since="$(( ${since%d} * 24 ))h"; fi

"$(dirname "$0")/compose.sh" logs --no-color --no-log-prefix --since "$since" nginx 2>/dev/null \
  | grep '^{' \
  | jq -rs --argjson top "$top" '
      def norm:
        sub("^/(?<k>filmes|series|franquias|animes)/[^/]+"; "/\(.k)/[slug]")
        | sub("^/u/[^/]+"; "/u/[nome]")
        | sub("^/pedido/[^/]+"; "/pedido/[code]")
        | gsub("[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}"; "[id]");
      def pct($p): if length == 0 then null else .[([((length * $p) | ceil) - 1, 0] | max)] end;
      def ms: if . == null then "-" else (. * 1000 | round | tostring) end;
      map(select(.u | test("^/(_next/static|media|brand|avatars|fx|seasonal|oscars|sounds)/|/events$|/overlay/stream$") | not))
      | group_by(.m + " " + (.u | norm))
      | map({
          route: (.[0].m + " " + (.[0].u | norm)),
          n: length,
          errors: (map(select(.s >= 500)) | length),
          rt: (map(.rt) | sort),
          urt: (map([.urt | split(", ")[] | tonumber?] | if length > 0 then add else empty end) | sort),
          kb: ((map(.b) | add) / length / 1024 | round)
        })
      | sort_by(-(.rt | pct(0.95)))
      | .[:$top]
      | def pad($w): tostring | if length >= $w then .[:$w] else . + (" " * ($w - length)) end;
        def lpad($w): tostring | if length >= $w then . else (" " * ($w - length)) + . end;
        def row: "\(.[0] | pad(46)) \(.[1] | lpad(8)) \(.[2] | lpad(5)) \(.[3] | lpad(6)) \(.[4] | lpad(6)) \(.[5] | lpad(7)) \(.[6] | lpad(8)) \(.[7] | lpad(7))";
        (["route", "requests", "5xx", "p50", "p95", "max", "p95 app", "avg KB"] | row),
        (.[] | [.route, .n, .errors, (.rt | pct(0.5) | ms), (.rt | pct(0.95) | ms),
                (.rt | last | ms), (.urt | pct(0.95) | ms), .kb] | row)
    '
