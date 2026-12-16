#!/bin/sh
set -eu

repo=$(cd "$(dirname "$0")/.." && pwd)
demo=/tmp/omp-message-nav-demo

rm -rf "$demo"
mkdir -p "$demo/project"

cat > "$demo/overlay.yml" <<'EOF'
memory:
  backend: off
autolearn:
  enabled: false
composer:
  predictions: false
startup:
  quiet: true
  checkUpdate: false
  setupWizard: false
statusLine:
  leftSegments: [model, mode, path, git]
  rightSegments: [context_pct]
EOF

cat > "$demo/project/wordfreq.py" <<'EOF'
import re
import sys
from collections import Counter


def words(text):
    return re.findall(r"[a-z']+", text.lower())


def main(path):
    with open(path, encoding="utf-8") as f:
        counts = Counter(words(f.read()))
    for word, n in counts.most_common():
        print(f"{n:5} {word}")


if __name__ == "__main__":
    main(sys.argv[1])
EOF

cat > "$demo/project/poem.txt" <<'EOF'
The fog comes on little cat feet.
It sits looking over harbor and city
on silent haunches and then moves on.
EOF

cd "$demo/project"
git init -q -b main
git add -A
git -c user.name=demo -c user.email=demo@example.com commit -qm "Add wordfreq"

set -- --config "$demo/overlay.yml" --session-dir "$demo/sessions" \
	--no-rules --no-skills --no-context-files --only-mcp=none --no-extensions --no-title \
	--tools read,bash,edit

omp -p "$@" --auto-approve --max-cost 1 --thinking medium \
	"What does wordfreq.py do? Run it on poem.txt and explain the output briefly."
omp -p -c "$@" --auto-approve --max-cost 1 --thinking medium \
	"Add a --top N flag that limits the output to the N most common words, then run it with --top 3."

cat > "$demo/run.sh" <<EOF
#!/bin/sh
cd "$demo/project"
exec omp -c $* -e "$repo/src/index.tsx"
EOF
chmod +x "$demo/run.sh"
