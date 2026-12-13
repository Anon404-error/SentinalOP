import re
from collections import Counter

PATTERNS = {
    "database": re.compile(r"database|sql|postgres|mysql|connection pool|deadlock|query timeout", re.I),
    "network": re.compile(r"network|timeout|connection refused|dns|socket|unreachable|502|503|504", re.I),
    "memory": re.compile(r"out of memory|oom|memoryerror|heap space|memory usage", re.I),
    "cpu": re.compile(r"cpu usage|high cpu|load average|thread starvation", re.I),
    "disk": re.compile(r"disk full|no space left|disk space|i/o error", re.I),
    "authentication": re.compile(r"unauthorized|forbidden|authentication failed|invalid token|401|403", re.I),
    "application": re.compile(r"exception|traceback|unhandled|fatal|panic|internal server error|500", re.I),
}

def normalize_logs(logs):
    normalized = []
    for item in logs:
        if isinstance(item, str):
            message = item
        elif isinstance(item, dict):
            message = item.get("message") or item.get("msg") or item.get("log") or ""
        else:
            message = getattr(item, "message", "")
        message = str(message).strip()
        if message:
            normalized.append(message[:4000])
    return normalized

def analyze_logs(logs):
    messages = normalize_logs(logs)
    counts = Counter()
    evidence = {key: [] for key in PATTERNS}
    for message in messages:
        for category, pattern in PATTERNS.items():
            if pattern.search(message):
                counts[category] += 1
                if len(evidence[category]) < 5 and message not in evidence[category]:
                    evidence[category].append(message)
    return {
        "total_logs": len(messages),
        "category_counts": {key: counts.get(key, 0) for key in PATTERNS},
        "evidence": {key: values for key, values in evidence.items() if values},
        "messages": messages,
    }
