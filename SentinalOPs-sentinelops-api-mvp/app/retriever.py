from pathlib import Path

CATEGORY_FILES = {
    "database": "database_troubleshooting.txt",
    "network": "network_troubleshooting.txt",
}

def retrieve_documents(categories):
    base = Path(__file__).resolve().parent.parent / "knowledge_base"
    if isinstance(categories, str):
        categories = [part for part in categories.lower().split() if part]
    results = []
    for category in categories:
        filename = CATEGORY_FILES.get(category)
        if filename:
            path = base / filename
            if path.exists():
                results.append({"title": path.stem.replace("_", " ").title(),
                                "content": path.read_text(encoding="utf-8")})
    return results
