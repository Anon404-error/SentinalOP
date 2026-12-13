def diagnose_issues(category_counts):
    detected = [name for name, count in category_counts.items() if count > 0]
    if not detected:
        return "No known failure signature was found in the supplied logs."
    labels = {
        "database": "database connectivity or query problems",
        "network": "network or downstream-service connectivity problems",
        "memory": "memory pressure or out-of-memory conditions",
        "cpu": "CPU saturation or thread starvation",
        "disk": "disk capacity or storage I/O problems",
        "authentication": "authentication or authorization failures",
        "application": "application exceptions or server-side failures",
    }
    return "Potential signals detected: " + "; ".join(labels[x] for x in detected) + "."
