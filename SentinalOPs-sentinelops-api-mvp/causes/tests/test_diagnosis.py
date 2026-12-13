from app.diagnosis import diagnose_issues

def test_diagnose_both():
    assert "database" in diagnose_issues({"database": 2, "network": 1})

def test_diagnose_none():
    assert "No known failure signature" in diagnose_issues({"database": 0, "network": 0})
