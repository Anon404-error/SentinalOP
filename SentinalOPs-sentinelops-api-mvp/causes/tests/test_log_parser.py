from app.log_analyzer import analyze_logs

def test_analyze_logs_both_categories():
    result = analyze_logs([
        {"message": "Database connection failed"},
        {"message": "Network error occurred"},
        {"message": "Database error occurred"},
        {"message": "Network connection failed"},
    ])
    assert result["category_counts"]["database"] == 2
    assert result["category_counts"]["network"] == 2

def test_analyze_logs_missing_message_and_empty():
    result = analyze_logs([{"status": "ok"}, {"msg": ""}, ""])
    assert result["total_logs"] == 0
    assert not result["evidence"]

def test_analyze_logs_accepts_strings_and_dicts():
    result = analyze_logs(["Network timeout", {"message": "Database down"}])
    assert result["category_counts"]["network"] == 1
    assert result["category_counts"]["database"] == 1
