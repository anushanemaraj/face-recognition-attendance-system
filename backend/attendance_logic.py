from datetime import datetime
from database.database import get_employee, mark_login, mark_logout, get_attendance


def mark_attendance_by_employee_id(employee_id):
    employee_id = employee_id.strip().upper()
    employee = get_employee(employee_id)

    if not employee:
        return {
            "success": False,
            "message": f"Employee '{employee_id}' not found"
        }

    records = get_attendance(employee_id=employee_id)
    today = datetime.now().strftime("%Y-%m-%d")

    today_record = None
    for row in records:
        if row["date"] == today:
            today_record = row
            break

    if today_record and today_record["login_time"] and not today_record["logout_time"]:
        success = mark_logout(employee_id)
        action = "logout"
        message = "Logout marked successfully"
    else:
        success = mark_login(employee_id)
        action = "login"
        message = "Login marked successfully"

    return {
        "success": success,
        "action": action,
        "employee_id": employee_id,
        "message": message
    }