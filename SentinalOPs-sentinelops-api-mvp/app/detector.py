def detect_incident(error_rate: float):
    if error_rate >= 0.25:
        return "HIGH_ERROR_RATE", "CRITICAL"
    if error_rate >= 0.10:
        return "ELEVATED_ERROR_RATE", "HIGH"
    if error_rate > 0:
        return "LOW_ERROR_RATE", "MEDIUM"
    return "NO_ERROR_RATE", "LOW"
